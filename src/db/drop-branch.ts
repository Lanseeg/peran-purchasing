import type {TransactionSql} from "postgres";

type Node={id:string;parent:string|null;category:string|null;family:string;level:"family"|"category"|"sub";
  name:string;archived:boolean;revision:number};
export type Drop={operation:"drop";id:string;revision:number;target:string;targetRevision:number;mode:"attach"|"merge"};

// Run inside editTree's organization lock and undo snapshot.
export async function dropBranch(tx:TransactionSql,org:string,change:Drop){
  const nodes=await tx<Node[]>`
    select id,null::uuid parent,null::uuid category,id family,'family' as level,name,archived,revision
      from peran.families where organization_id=${org}
    union all select id,family_id,id,family_id,'category',name,archived,revision
      from peran.categories where organization_id=${org}
    union all select s.id,coalesce(s.parent_sub_id,s.category_id),s.category_id,c.family_id,'sub',s.name,s.archived,s.revision
      from peran.subcategories s join peran.categories c on c.organization_id=s.organization_id and c.id=s.category_id
      where s.organization_id=${org}`;
  const index=new Map(nodes.map(n=>[n.id,n]));
  const source=index.get(change.id),target=index.get(change.target);
  if(!source||!target||source.revision!==change.revision||target.revision!==change.targetRevision)
    throw Error("STALE_SEGMENT");
  if(!["attach","merge"].includes(change.mode)||change.mode==="attach"&&source.parent===target.id)
    throw Error("INVALID_SEGMENT");
  for(const start of [source,target]){
    const seen=new Set<string>();
    for(let n:Node|undefined=start;n;n=n.parent?index.get(n.parent):undefined){
      if(n.archived||seen.has(n.id)||start===target&&n.id===source.id)throw Error("INVALID_SEGMENT");
      seen.add(n.id);
    }
  }
  const children=new Map<string,Node[]>(),taken=new Set<string>();
  const key=(scope:string|null,name:string)=>scope+":"+name.toLowerCase();
  for(const n of nodes){
    if(!n.parent)continue;
    const siblings=children.get(n.parent)??[];
    siblings.push(n);children.set(n.parent,siblings);
    taken.add(key(n.level==="category"?n.family:n.category,n.name));
  }
  function unique(n:Node,parent:Node){
    const scope=parent.category??parent.family;
    if(n.level==="sub"&&n.category===scope||n.level==="category"&&n.family===scope)return n.name;
    let name=n.name;
    for(let i=2;taken.has(key(scope,name));i++)name=n.name.slice(0,185)+" ("+i+")";
    taken.add(key(scope,name));
    return name;
  }
  async function move(n:Node,parent:Node,merge=false){
    const childrenHere=children.get(n.id)??[];
    let dest=parent;
    if(!merge){
      const name=unique(n,parent);
      const sub=parent.level==="sub"?parent.id:null;
      if(parent.level==="family"&&n.level==="category"){
        await tx`update peran.categories set family_id=${parent.id},name=${name} where organization_id=${org} and id=${n.id}`;
        return;
      }
      if(parent.category&&n.level==="sub"){
        // Preserve the full subtree's identities, including archived descendants.
        const queue=[n],labels=[];
        for(const row of queue){
          queue.push(...(children.get(row.id)??[]));
          labels.push({id:row.id,name:row===n?name:unique(row,parent)});
        }
        await tx`update peran.subcategories s set name=p.name,category_id=${parent.category},
          parent_sub_id=case when s.id=${n.id} then ${sub}::uuid else s.parent_sub_id end
          from jsonb_to_recordset(${JSON.stringify(labels)}::text::jsonb) p(id uuid,name text)
          where s.organization_id=${org} and s.id=p.id`;
        return;
      }
      const [created]=parent.category
        ?await tx`insert into peran.subcategories(organization_id,category_id,parent_sub_id,name)
          values(${org},${parent.category},${sub},${name}) returning id`
        :await tx`insert into peran.categories(organization_id,family_id,name) values(${org},${parent.family},${name}) returning id`;
      dest={...n,id:created.id,category:parent.category??created.id,family:parent.family,level:parent.category?"sub":"category",parent:parent.id,name};
    }
    for(const child of childrenHere)await move(child,dest);
    await tx`update peran.items set subcategory_id=${dest.id} where organization_id=${org} and subcategory_id=${n.id}`;
    await tx`update peran.classification_rules set subcategory_id=${dest.id} where organization_id=${org} and subcategory_id=${n.id}`;
    await tx`update peran.group_destinations set subcategory_id=${dest.id},curated=true where organization_id=${org} and subcategory_id=${n.id}`;
    if(n.level==="family"){
      await tx`set local role none`;
      await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id)
        select organization_id,${dest.family},user_id from peran.buyer_scopes where organization_id=${org} and family_id=${n.id} on conflict do nothing`;
      await tx`delete from peran.buyer_scopes where organization_id=${org} and family_id=${n.id}`;
      await tx`set local role authenticated`;
    }
    const table=n.level==="family"?tx`peran.families`:n.level==="category"?tx`peran.categories`:tx`peran.subcategories`;
    if(!n.archived){
      const [done]=await tx`update ${table} set archived=true where organization_id=${org} and id=${n.id} and revision=${n.revision} returning id`;
      if(!done)throw Error("STALE_SEGMENT");
    }else if(!merge){
      const replacement=dest.level==="category"?tx`peran.categories`:tx`peran.subcategories`;
      await tx`update ${replacement} set archived=true where organization_id=${org} and id=${dest.id}`;
    }
  }
  await move(source,target,change.mode==="merge");
}
