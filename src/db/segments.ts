import {spendRules} from "./spend-rules.ts";
import type { TransactionSql } from "postgres";

export type Level = "family" | "category" | "sub";
export type Segment = {sources?:string[];archived:boolean;level:Level;id:string;parent:string|null;name:string;revision:number;items:number;lines?:number};
export type SegmentChange = Pick<Segment,"level"|"parent"|"name"> & (
  {operation:"create"} | {operation:"rename"|"move"|"archive"|"restore";id:string;revision:number}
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
      select s.id,s.category_id,s.name,s.revision,s.archived,count(i.id)::int as items,coalesce(max(sp.lines),0)::int as lines,sp.sources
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
      coalesce(sum(b.items),0)::int as items,coalesce(sum(b.lines),0)::int as lines,null::text[] sources
    from peran.families f left join branches b on b.family_id=f.id
    where f.organization_id=${org} group by f.id
    union all select 'category',id,family_id,name,revision,archived,items,lines,null::text[] from branches
    union all select 'sub',id,category_id,name,revision,archived,items,lines,sources from leaves
    order by name,id`;
  const index=new Map(nodes.map(n=>[n.id,n]));
  for(const level of ["sub","category"])for(const n of nodes){
    if(n.level!==level||!n.parent||!n.sources?.length)continue;
    const parent=index.get(n.parent);
    if(parent)parent.sources=[...new Set([...(parent.sources??[]),...n.sources])].sort();
  }
  return nodes;
}

const uuid = (id:unknown) => typeof id==="string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

export async function saveSegment(tx:TransactionSql, org:string, input:SegmentChange) {
  if (!input || typeof input.name!=="string") throw Error("INVALID_SEGMENT");
  const {level,parent,operation} = input;
  const name = input.name.trim().replace(/ +/g," ");
  if (!name || name.length>200 || /\p{Cc}/u.test(name) ||
      !["family","category","sub"].includes(level) ||
      (level==="family" ? parent!==null : !uuid(parent)) ||
      !["create","rename","move","archive","restore"].includes(operation)) throw Error("INVALID_SEGMENT");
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
