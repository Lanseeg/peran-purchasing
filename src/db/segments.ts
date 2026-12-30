import {dropBranch,type Drop} from "./drop-branch.ts";
import {spendRules,classificationId} from "./spend-rules.ts";
import type { TransactionSql } from "postgres";

export type Level = "family" | "category" | "sub";
export type Segment = {archivedItems?:number;rules?:number;mappings?:number;directItems?:number;directLines?:number;treeParent?:string|null;sources?:string[];archived:boolean;level:Level;id:string;parent:string|null;name:string;revision:number;items:number;lines?:number};
export type PromotionBranch={id:string;revision:number};
export type SegmentChange = Drop | {operation:"moveItems";target:string;targetRevision:number;items:{id:string;revision:number}[]} | {operation:"undo";token:string} | {operation:"renameItem";target?:string;id:string;name:string;revision:number} | Pick<Segment,"level"|"parent"|"name"> & (
  {operation:"create";nestUnder?:string} | {operation:"nest";id:string;revision:number;target:string;targetRevision:number} | {operation:"split";id:string;revision:number;children:string[]} | {operation:"merge";target:string;targetRevision:number;id:string;revision:number} | {operation:"promote";absorb?:boolean;id:string;revision:number;parentRevision:number;branches:PromotionBranch[]} | {operation:"rename"|"move"|"archive"|"restore";id:string;revision:number}
);

// Count each direct attachment once, then roll it up through the recursive path.
export async function segments(tx:TransactionSql, org:string) {
  const nodes=await tx<Segment[]>`
    with spend as (
      select ${classificationId(tx)} as id,count(*)::int as lines,array_agg(distinct l.source_key) sources
      from peran.purchase_order_lines l
      left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
      ${spendRules(tx)}
      where l.organization_id=${org} and not l.is_deleted group by 1
    ), catalog as (
      select 'family' as level,id,null::uuid as parent,name,revision,archived,null::uuid as "treeParent" from peran.families where organization_id=${org}
      union all select 'category',id,family_id,name,revision,archived,null::uuid from peran.categories where organization_id=${org}
      union all select 'sub',id,category_id,name,revision,archived,parent_sub_id from peran.subcategories where organization_id=${org}
    ), counts as (
      select subcategory_id id,count(*) filter(where not archived)::int items,
        count(*) filter(where archived)::int archived_items from peran.items where organization_id=${org} group by 1
    ), rules as (
      select subcategory_id id,count(*)::int n from peran.classification_rules where organization_id=${org} group by 1
    ), mappings as (
      select subcategory_id id,count(*)::int n from peran.group_destinations where organization_id=${org} group by 1
    )
    select c.*,coalesce(i.items,0) items,coalesce(sp.lines,0) as lines,sp.sources,
      coalesce(i.archived_items,0) "archivedItems",coalesce(r.n,0) rules,coalesce(m.n,0) mappings
    from catalog c left join counts i on i.id=c.id left join spend sp on sp.id=c.id
    left join rules r on r.id=c.id left join mappings m on m.id=c.id order by c.name`;
  const index=new Map(nodes.map(n=>[n.id,n]));
  for(const n of nodes){n.directItems=n.items;n.directLines=n.lines;}
  for(const n of nodes){
    let next=n.treeParent??n.parent;
    for(let depth=0;next&&depth<nodes.length;depth++){
      const ancestor=index.get(next);
      if(!ancestor)break;
      ancestor.items+=n.directItems??0;
      ancestor.lines=(ancestor.lines??0)+(n.directLines??0);
      if(n.sources?.length)ancestor.sources=[...new Set([...(ancestor.sources??[]),...n.sources])].sort();
      next=ancestor.treeParent??ancestor.parent;
    }
  }
  for(const node of nodes)if(!node.treeParent)delete node.treeParent;
  return nodes;
}

const uuid = (id:unknown) => typeof id==="string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

export async function saveSegment(tx:TransactionSql, org:string, input:SegmentChange) {
  if(input?.operation==="drop"){
    if(!uuid(input.id)||!uuid(input.target))throw Error("INVALID_SEGMENT");
    await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${org}::text,0))`;
    return dropBranch(tx,org,input);
  }
  if(input?.operation==="moveItems"){
    const {items,target,targetRevision}=input;
    if(!uuid(target)||!Number.isSafeInteger(targetRevision)||!Array.isArray(items)||!items.length||
      items.some(r=>!uuid(r?.id)||!Number.isSafeInteger(r.revision))||
      new Set(items.map(r=>r.id.toLowerCase())).size!==items.length)throw Error("INVALID_SEGMENT");
    const [branch]=await tx`select id from peran.classification_targets where organization_id=${org}
      and id=${target} and revision=${targetRevision} and not archived`;
    if(!branch)throw Error("STALE_SEGMENT");
    // editTree runs this in a serializable transaction. Any mismatch rolls back the entire batch.
    const changed=await tx`update peran.items i set subcategory_id=${target}
      from jsonb_to_recordset(${JSON.stringify(items.map(({id,revision})=>({id,revision})))}::jsonb) as r(id uuid,revision integer)
      where i.organization_id=${org} and i.id=r.id and i.revision=r.revision and not i.archived
        and i.subcategory_id is distinct from ${target}::uuid returning i.id`;
    if(changed.length!==items.length)throw Error("STALE_SEGMENT");
    return;
  }
  if (!input || input.operation==="undo" || typeof input.name!=="string") throw Error("INVALID_SEGMENT");
  if(input.operation==="renameItem"){
    const label=input.name.trim();
    if(!uuid(input.id)||!Number.isSafeInteger(input.revision)||!label||label.length>200||/\p{Cc}/u.test(label))throw Error("INVALID_ITEM");
    if(input.target!==undefined){
      if(!uuid(input.target))throw Error("INVALID_ITEM");
      const [active]=await tx`select id from peran.classification_targets where organization_id=${org} and id=${input.target} and not archived`;
      if(!active)throw Error("STALE_SEGMENT");
    }
    const [row]=await tx`update peran.items set name=${label}
      ${input.target?tx`,subcategory_id=${input.target}`:tx``} where organization_id=${org} and id=${input.id}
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
  async function linked(node:string){
    const rows=await tx`select 1 from peran.items where organization_id=${org} and subcategory_id=${node}
      union all select 1 from peran.classification_rules where organization_id=${org} and subcategory_id=${node}
      union all select 1 from peran.group_destinations where organization_id=${org} and subcategory_id=${node} limit 1`;
    return !!rows.length;
  }
  async function transfer(from:string,target:string){
    await tx`update peran.items set subcategory_id=${target} where organization_id=${org} and subcategory_id=${from}`;
    await tx`update peran.classification_rules set subcategory_id=${target} where organization_id=${org} and subcategory_id=${from}`;
    await tx`update peran.group_destinations set subcategory_id=${target},curated=true where organization_id=${org} and subcategory_id=${from}`;
  }
  async function flatten(root:string,target:string){
    await relocate(root,target,null,true);
    await transfer(root,target);
    await tx`update peran.subcategories set archived=true where organization_id=${org} and id=${root}`;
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
  if((operation==="split"||operation==="archive")&&await linked(id!))throw Error("TREE_TARGET");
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
      if(level==="family"||input.absorb!==undefined&&typeof input.absorb!=="boolean")throw Error("INVALID_SEGMENT");
      if(level==="sub"){
        const [node]=await tx`select parent_sub_id from peran.subcategories where organization_id=${org} and id=${id}`;
        if(node.parent_sub_id){
          const [above]=await tx`select parent_sub_id,revision from peran.subcategories where organization_id=${org} and id=${node.parent_sub_id} and not archived for update`;
          if(!above||above.revision!==input.parentRevision)throw Error("STALE_SEGMENT");
          if(input.absorb){
            await relocate(input.id,parent!,node.parent_sub_id,true);
            await transfer(input.id,node.parent_sub_id);
            await tx`update peran.subcategories set archived=true where organization_id=${org} and id=${id}`;
          }else{
            await tx`update peran.subcategories set parent_sub_id=${above.parent_sub_id},name=${name} where organization_id=${org} and id=${id}`;
          }
          return;
        }
        const [current]=await tx`select c.family_id,c.revision from peran.categories c
          join peran.families f on f.organization_id=c.organization_id and f.id=c.family_id
          where c.organization_id=${org} and c.id=${parent} and not c.archived and not f.archived for update of c,f`;
        if(!current||current.revision!==input.parentRevision)throw Error("STALE_SEGMENT");
        const siblings=await tx`select id from peran.subcategories where organization_id=${org} and category_id=${parent}
          and id<>${id} and parent_sub_id is null and not archived limit 1`;
        let destination=parent!;
        if(!input.absorb){
          const [same]=await tx`select id from peran.categories where organization_id=${org} and family_id=${current.family_id}
            and lower(regexp_replace(name,' +',' ','g'))=lower(${name})`;
          if(same&&same.id!==parent)throw Error("DUPLICATE_SEGMENT");
          if(!same){
            if(!siblings.length&&!await linked(parent!)){
              await tx`update peran.categories set name=${name} where organization_id=${org} and id=${parent}`;
            }else{
              const [created]=await tx`insert into peran.categories(organization_id,family_id,name) values(${org},${current.family_id},${name}) returning id`;
              destination=created.id;
            }
          }
        }
        await flatten(input.id,destination);
        return;
      }
      const [old]=await tx`select revision from peran.families where organization_id=${org} and id=${parent} and not archived for update`;
      if(!old||old.revision!==input.parentRevision)throw Error("STALE_SEGMENT");
      const children=await tx`select id,name,revision from peran.subcategories where organization_id=${org} and category_id=${id}
        and parent_sub_id is null and not archived order by id for update`;
      if(!Array.isArray(input.branches)||children.length!==input.branches.length||
        children.some(c=>!input.branches.some(b=>b.id===c.id&&b.revision===c.revision)))throw Error("STALE_SEGMENT");
      const [family]=await tx`insert into peran.families(organization_id,name) values(${org},${name}) returning id`;
      for(const row of children){
        const [category]=await tx`insert into peran.categories(organization_id,family_id,name) values(${org},${family.id},${row.name}) returning id`;
        await flatten(row.id,category.id);
      }
      await transfer(input.id,family.id);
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
    await transfer(input.id,target);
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
