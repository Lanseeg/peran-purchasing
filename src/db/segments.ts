import type { TransactionSql } from "postgres";

export type Level = "family" | "category" | "sub";
export type Segment = {level:Level;id:string;parent:string|null;name:string;revision:number;items:number};
export type SegmentChange = Pick<Segment,"level"|"parent"|"name"> & (
  {operation:"create"} | {operation:"rename";id:string;revision:number}
);

// One row per node, even when the branch is empty. Count items once at the leaf.
export async function segments(tx:TransactionSql, org:string) {
  return tx<Segment[]>`
    with leaves as (
      select s.id,s.category_id,s.name,s.revision,count(i.id)::int as items
      from peran.subcategories s left join peran.items i
        on i.organization_id=s.organization_id and i.subcategory_id=s.id
      where s.organization_id=${org} group by s.id
    ), branches as (
      select c.id,c.family_id,c.name,c.revision,coalesce(sum(l.items),0)::int as items
      from peran.categories c left join leaves l on l.category_id=c.id
      where c.organization_id=${org} group by c.id
    )
    select 'family' as level,f.id,null::uuid as parent,f.name,f.revision,
      coalesce(sum(b.items),0)::int as items
    from peran.families f left join branches b on b.family_id=f.id
    where f.organization_id=${org} group by f.id
    union all select 'category',id,family_id,name,revision,items from branches
    union all select 'sub',id,category_id,name,revision,items from leaves
    order by name,id`;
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
      (operation!=="create" && operation!=="rename")) throw Error("INVALID_SEGMENT");
  const id = operation==="rename" ? input.id : null;
  if (operation==="rename" && (!uuid(id) || !Number.isSafeInteger(input.revision)))
    throw Error("INVALID_SEGMENT");

  // Serialize only classification writes in this organization. No rewrite of legacy names.
  await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${org}::text,0))`;
  const table = level==="family" ? tx`peran.families` :
    level==="category" ? tx`peran.categories` : tx`peran.subcategories`;
  const column = level==="category" ? tx`family_id` : tx`category_id`;
  const scope = level==="family" ? tx`organization_id=${org}` :
    tx`organization_id=${org} and ${column}=${parent}`;
  if (parent) {
    const ancestor = level==="category" ? tx`peran.families` : tx`peran.categories`;
    const [found] = await tx`select id from ${ancestor} where organization_id=${org} and id=${parent}`;
    if (!found) throw Error("INVALID_SEGMENT");
  }
  const [duplicate] = await tx`select id from ${table} where ${scope}
    and id is distinct from ${id}::uuid and lower(regexp_replace(name,' +',' ','g'))=lower(${name}) limit 1`;
  if (duplicate) throw Error("DUPLICATE_SEGMENT");
  if (operation==="rename") {
    const [updated] = await tx`update ${table} set name=${name} where ${scope}
      and id=${id} and revision=${input.revision} returning id`;
    if (!updated) throw Error("STALE_SEGMENT");
  } else if (level==="family") {
    await tx`insert into peran.families(organization_id,name) values(${org},${name})`;
  } else {
    await tx`insert into ${table}(organization_id,name,${column}) values(${org},${name},${parent})`;
  }
}
