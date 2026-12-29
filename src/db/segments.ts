import {spendRules} from "./spend-rules.ts";
import type { TransactionSql } from "postgres";

export type Level = "family" | "category" | "sub";
export type Segment = {treeParent?:string|null;sources?:string[];archived:boolean;level:Level;id:string;parent:string|null;name:string;revision:number;items:number;lines?:number};
export type PromotionBranch={id:string;revision:number;category:string;leaf:string};
export type SegmentChange = {operation:"undo";token:string} | {operation:"renameItem";id:string;name:string;revision:number} | Pick<Segment,"level"|"parent"|"name"> & (
  {operation:"create";nestUnder?:string} | {operation:"nest";id:string;revision:number;target:string;targetRevision:number} | {operation:"split";id:string;revision:number;children:string[]} | {operation:"merge";target:string;targetRevision:number;id:string;revision:number} | {operation:"promote";id:string;revision:number;parentRevision:number;branches:PromotionBranch[]} | {operation:"rename"|"move"|"archive"|"restore";id:string;revision:number}
);

// One row per node, even when the branch is empty. Count items once at the leaf.
export async function segments(tx:TransactionSql, org:string) {
  const nodes=await tx<Segment[]>`
    with spend as (
      select coalesce(i.subcategory_id,cr.subcategory_id,ar.subcategory_id) as id,count(*)::int as lines,array_agg(distinct l.source_key) sources
      from peran.purchase_order_lines l
      left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
      ${spendRules(tx)}
      where l.organization_id=${org} and not l.is_deleted group by 1
    ), leaves as (
      select s.id,s.category_id,s.parent_sub_id,s.name,s.revision,s.archived,count(i.id)::int as items,coalesce(max(sp.lines),0)::int as lines,sp.sources
      from peran.subcategories s left join peran.items i
        on i.organization_id=s.organization_id and i.subcategory_id=s.id and not i.archived
      left join spend sp on sp.id=s.id
      where s.organization_id=${org} group by s.id,sp.sources
    ), branches as (
      select c.id,c.family_id,c.name,c.revision,c.archived,coalesce(sum(l.items),0)::int as items,coalesce(sum(l.lines),0)::int as lines
      from peran.categories c left join leaves l on l.category_id=c.id
      where c.organization_id=${org} group by c.id
    )
    select 'family' as level,f.id,null::uuid as parent,f.name,f.revision,f.archived,
      coalesce(sum(b.items),0)::int as items,coalesce(sum(b.lines),0)::int as lines,null::text[] sources,null::uuid as "treeParent"
    from peran.families f left join branches b on b.family_id=f.id
    where f.organization_id=${org} group by f.id
    union all select 'category',id,family_id,name,revision,archived,items,lines,null::text[],null::uuid from branches
    union all select 'sub',id,category_id,name,revision,archived,items,lines,sources,parent_sub_id from leaves
    order by name,id`;
  const index=new Map(nodes.map(n=>[n.id,n]));
  for(const level of ["sub","category"])for(const n of nodes){
    if(n.level!==level||!n.parent||!n.sources?.length)continue;
    const parent=index.get(n.parent);
    if(parent)parent.sources=[...new Set([...(parent.sources??[]),...n.sources])].sort();
  }
  for(const node of nodes)if(!node.treeParent)delete node.treeParent;
  return nodes;
}

const uuid = (id:unknown) => typeof id==="string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

export async function saveSegment(tx:TransactionSql, org:string, input:SegmentChange) {
  if (!input || input.operation==="undo" || typeof input.name!=="string") throw Error("INVALID_SEGMENT");
  if(input.operation==="renameItem"){
    const label=input.name.trim();
    if(!uuid(input.id)||!Number.isSafeInteger(input.revision)||!label||label.length>200||/\p{Cc}/u.test(label))throw Error("INVALID_ITEM");
    const [row]=await tx`update peran.items set name=${label} where organization_id=${org} and id=${input.id}
      and revision=${input.revision} and not archived returning id`;
    if(!row)throw Error("STALE_ITEM");
    return;
  }
  const {level,parent,operation} = input;
  const name = input.name.trim().replace(/ +/g," ");
  if (!name || name.length>200 || /\p{Cc}/u.test(name) ||
      !["family","category","sub"].includes(level) ||
      (level==="family" ? parent!==null : !uuid(parent)) ||
      !["nest","split","merge","promote","create","rename","move","archive","restore"].includes(operation)) throw Error("INVALID_SEGMENT");
  const id = operation!=="create" ? input.id : null;
  if (operation!=="create" && (!uuid(id) || !Number.isSafeInteger(input.revision)))
    throw Error("INVALID_SEGMENT");

  // Serialize only classification writes in this organization. No rewrite of legacy names.
  await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${org}::text,0))`;
  const table = level==="family" ? tx`peran.families` :
    level==="category" ? tx`peran.categories` : tx`peran.subcategories`;
  const column = level==="category" ? tx`family_id` : tx`category_id`;
  const scope = level==="family" ? tx`organization_id=${org}` :
    tx`organization_id=${org} and ${column}=${parent}`;
  async function relocate(root:string,category:string,parentSub:string|null,merge=false){
    const descendants=await tx`with recursive branch as (
      select id,parent_sub_id from peran.subcategories where organization_id=${org} and id=${root}
      union all select s.id,s.parent_sub_id from peran.subcategories s join branch b on s.parent_sub_id=b.id where s.organization_id=${org}
    ) select id from branch`;
    const ids=descendants.map(r=>r.id);
    if(parentSub&&ids.includes(parentSub))throw Error("INVALID_SEGMENT");
    await tx`update peran.subcategories set category_id=${category},
      parent_sub_id=case when id=${root} or (${merge} and parent_sub_id=${root}) then ${parentSub}::uuid else parent_sub_id end
      where organization_id=${org} and id=any(${ids}::uuid[]) and (not ${merge} or id<>${root})`;
  }
  if(operation==="nest"||operation==="create"&&input.nestUnder!==undefined){
    const destination=operation==="nest"?input.target:input.nestUnder;
    if(level!=="sub"||!uuid(destination))throw Error("INVALID_SEGMENT");
    const [dest]=await tx`select id,category_id,revision from peran.subcategories where organization_id=${org} and id=${destination!} and not archived for update`;
    if(!dest||operation==="nest"&&dest.revision!==input.targetRevision)throw Error("STALE_SEGMENT");
    if(operation==="create"){
      if(dest.category_id!==parent)throw Error("STALE_SEGMENT");
      await tx`insert into peran.subcategories(organization_id,category_id,parent_sub_id,name) values(${org},${parent},${dest.id},${name})`;
    }else{
      const [row]=await tx`select id from peran.subcategories where organization_id=${org} and id=${id} and not archived and revision=${input.revision} for update`;
      if(!row)throw Error("STALE_SEGMENT");
      await relocate(row.id,dest.category_id,dest.id);
    }
    return;
  }
  if(operation==="split"){
    if(level!=="family"||!Array.isArray(input.children))throw Error("INVALID_SEGMENT");
    const [root]=await tx`select id from peran.families where organization_id=${org} and id=${id} and not archived and revision=${input.revision} for update`;
    const children=await tx`select id,name,revision from peran.categories where organization_id=${org} and family_id=${id} and not archived order by id for update`;
    if(!root||!children.length||children.map(c=>c.id+":"+c.revision).join()!==[...input.children].sort().join())throw Error("STALE_SEGMENT");
    const names=await tx`select lower(name) as name from peran.families where organization_id=${org}`;
    const used=new Set(names.map(r=>r.name));
    for(const c of children){
      if(used.has(c.name.toLowerCase()))throw Error("DUPLICATE_SEGMENT");
      used.add(c.name.toLowerCase());
      const [f]=await tx`insert into peran.families(organization_id,name) values(${org},${c.name}) returning id`;
      await tx`update peran.categories set family_id=${f.id} where organization_id=${org} and id=${c.id}`;
      await tx`set local role none`;
      await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id)
        select organization_id,${f.id},user_id from peran.buyer_scopes where organization_id=${org} and family_id=${id}`;
      await tx`set local role authenticated`;
    }
    await tx`update peran.families set archived=true,name=case when name='À organiser' then ${"ERP "+id} else name end where organization_id=${org} and id=${id}`;
    return;
  }
  if(operation==="archive"){
    const rows=level==="family"?await tx`select 1 from peran.categories where organization_id=${org} and family_id=${id} and not archived limit 1`
      :level==="category"?await tx`select 1 from peran.subcategories where organization_id=${org} and category_id=${id} and not archived limit 1`
      :await tx`select 1 from peran.subcategories where organization_id=${org} and parent_sub_id=${id} and not archived
        union all select 1 from peran.items where organization_id=${org} and subcategory_id=${id}
        union all select 1 from peran.classification_rules where organization_id=${org} and subcategory_id=${id}
        union all select 1 from peran.group_destinations where organization_id=${org} and subcategory_id=${id} limit 1`;
    if(rows.length)throw Error("TREE_TARGET");
  }
  if(operation==="merge"||operation==="promote"){
    const [source]=await tx`select id from ${table} where ${scope} and id=${id} and not archived and revision=${input.revision} for update`;
    if(!source)throw Error("STALE_SEGMENT");
    if(operation==="promote"){
      if(level==="family"||!Array.isArray(input.branches))throw Error("INVALID_SEGMENT");
      // Every live leaf keeps its id. Items, rules and ERP bindings all reference this id.
      const leaves=level==="sub"?[{id,revision:input.revision}]:
        await tx`select id,revision from peran.subcategories where organization_id=${org} and category_id=${id} and parent_sub_id is null
          and not archived order by id for update`;
      const expected=new Map(leaves.map(l=>[l.id,l.revision]));
      const names=new Set<string>();
      const plan=input.branches.map(b=>{
        if(!b||typeof b.category!=="string"||typeof b.leaf!=="string")throw Error("INVALID_SEGMENT");
        if(!expected.has(b.id)||expected.get(b.id)!==b.revision)throw Error("STALE_SEGMENT");
        expected.delete(b.id);
        const category=b.category.trim().replace(/ +/g," "),leaf=b.leaf.trim().replace(/ +/g," ");
        if([category,leaf].some(v=>!v||v.length>200||/\p{Cc}/u.test(v))||level==="sub"&&category!==name)
          throw Error("INVALID_SEGMENT");
        const key=category.toLowerCase();
        if(names.has(key)||key===leaf.toLowerCase()||level==="category"&&key===name.toLowerCase())
          throw Error("DUPLICATE_SEGMENT");
        names.add(key);
        return {id:b.id,category,leaf};
      });
      if(expected.size)throw Error("STALE_SEGMENT");
      if(level==="sub"){
        const [current]=await tx`select c.family_id,c.revision from peran.categories c
          join peran.families f on f.organization_id=c.organization_id and f.id=c.family_id
          where c.organization_id=${org} and c.id=${parent} and not c.archived and not f.archived for update of c,f`;
        if(!current||current.revision!==input.parentRevision)throw Error("STALE_SEGMENT");
        const [same]=await tx`select id from peran.categories where organization_id=${org} and family_id=${current.family_id}
          and lower(regexp_replace(name,' +',' ','g'))=lower(${name})`;
        if(same&&same.id!==parent)throw Error("DUPLICATE_SEGMENT");
        if(same&&(await tx`select id from peran.subcategories where organization_id=${org} and category_id=${parent}
          and id<>${id} and lower(regexp_replace(name,' +',' ','g'))=lower(${plan[0].leaf})`).length)throw Error("DUPLICATE_SEGMENT");
        const category=same??(await tx`insert into peran.categories(organization_id,family_id,name)
          values(${org},${current.family_id},${name}) returning id`)[0];
        await relocate(input.id,category.id,null);
        await tx`update peran.subcategories set name=${plan[0].leaf} where organization_id=${org} and id=${id}`;
        return;
      }
      const [old]=await tx`select revision from peran.families where organization_id=${org} and id=${parent} and not archived for update`;
      if(!old||old.revision!==input.parentRevision)throw Error("STALE_SEGMENT");
      if((await tx`select id from peran.families where organization_id=${org} and lower(regexp_replace(name,' +',' ','g'))=lower(${name})`).length)throw Error("DUPLICATE_SEGMENT");
      const [family]=await tx`insert into peran.families(organization_id,name) values(${org},${name}) returning id`;
      for(const row of plan){
        const [category]=await tx`insert into peran.categories(organization_id,family_id,name) values(${org},${family.id},${row.category}) returning id`;
        await relocate(row.id,category.id,null);
        await tx`update peran.subcategories set name=${row.leaf} where organization_id=${org} and id=${row.id}`;
      }
      await tx`update peran.categories set archived=true where organization_id=${org} and id=${id}`;
      await tx`set local role none`;
      await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id)
        select organization_id,${family.id},user_id from peran.buyer_scopes where organization_id=${org} and family_id=${parent}`;
      await tx`set local role authenticated`;
      return;
    }
    const target=input.target;
    if(!uuid(target)||target===id||!Number.isSafeInteger(input.targetRevision))throw Error("INVALID_SEGMENT");
    const [dest]=await tx`select id from ${table} where organization_id=${org} and id=${target} and not archived and revision=${input.targetRevision} for update`;
    if(!dest)throw Error("STALE_SEGMENT");
    if(level==="sub"){
      const [anchor]=await tx`select id,category_id from peran.subcategories where organization_id=${org} and id=${target}`;
      if(anchor?.category_id)await relocate(input.id,anchor.category_id,target,true);
      await tx`update peran.items set subcategory_id=${target} where organization_id=${org} and subcategory_id=${id}`;
      await tx`update peran.classification_rules set subcategory_id=${target} where organization_id=${org} and subcategory_id=${id}`;
      await tx`update peran.group_destinations set subcategory_id=${target},curated=true where organization_id=${org} and subcategory_id=${id}`;
    }else{
      const children=level==="family"?tx`peran.categories`:tx`peran.subcategories`;
      const fk=level==="family"?tx`family_id`:tx`category_id`;
      // Keep both branches when their labels coincide. Never merge leaves implicitly.
      const rows=await tx`select id,name,${fk} as parent from ${children} where organization_id=${org} and ${fk} in (${id},${target}) order by id for update`;
      const names=new Set(rows.filter(r=>r.parent===target).map(r=>r.name.toLowerCase()));
      for(const row of rows.filter(r=>r.parent===id)){
        let label=row.name;
        for(let i=2;names.has(label.toLowerCase());i++)label=row.name.slice(0,185)+" ("+i+")";
        names.add(label.toLowerCase());
        await tx`update ${children} set ${fk}=${target},name=${label} where organization_id=${org} and id=${row.id}`;
      }
      if(level==="family"){
        // Both rows were locked and authorized via segment RLS. Only transfer private assignments.
        await tx`set local role none`;
        await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id)
          select organization_id,${target},user_id from peran.buyer_scopes where organization_id=${org} and family_id=${id} on conflict do nothing`;
        await tx`delete from peran.buyer_scopes where organization_id=${org} and family_id=${id}`;
        await tx`set local role authenticated`;
      }
    }
    await tx`update ${table} set archived=true,name=case when name='À organiser' then ${"Fusion "+id} else name end where organization_id=${org} and id=${id}`;
    return;
  }
  if(operation==="archive"||operation==="restore"){
    const [changed]=await tx`update ${table} set archived=${operation==="archive"}
      where ${scope} and id=${id} and archived=${operation==="restore"} and revision=${input.revision} returning id`;
    if(!changed)throw Error("STALE_SEGMENT");
    return;
  }
  if (parent) {
    const ancestor = level==="category" ? tx`peran.families` : tx`peran.categories`;
    const [found] = await tx`select id from ${ancestor} where organization_id=${org} and id=${parent} and not archived`;
    if (!found) throw Error("INVALID_SEGMENT");
  }
  const [duplicate] = await tx`select id from ${table} where ${scope}
    and id is distinct from ${id}::uuid and lower(regexp_replace(name,' +',' ','g'))=lower(${name}) limit 1`;
  if (duplicate) throw Error("DUPLICATE_SEGMENT");
  if(operation==="move"){
    if(level==="family")throw Error("INVALID_SEGMENT");
    if(level==="sub"){
      const [changed]=await tx`update peran.subcategories set name=${name} where organization_id=${org} and id=${id} and not archived and revision=${input.revision} returning id`;
      if(!changed)throw Error("STALE_SEGMENT");
      await relocate(changed.id,parent!,null);
      return;
    }
    const [updated]=await tx`update ${table} set name=${name},${column}=${parent}
      where organization_id=${org} and id=${id} and not archived and revision=${input.revision} returning id`;
    if(!updated)throw Error("STALE_SEGMENT");
  } else if (operation==="rename") {
    const [updated] = await tx`update ${table} set name=${name} where ${scope}
      and id=${id} and revision=${input.revision} returning id`;
    if (!updated) throw Error("STALE_SEGMENT");
  } else if (level==="family") {
    await tx`insert into peran.families(organization_id,name) values(${org},${name})`;
  } else {
    await tx`insert into ${table}(organization_id,name,${column}) values(${org},${name},${parent})`;
  }
}
