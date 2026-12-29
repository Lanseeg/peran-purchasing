import type {TransactionSql} from "postgres";
import {automaticPrefix,manualPrefix} from "./spend-rules.ts";

export type GroupKey={source:string;code:string;leaf:string|null};
export type GroupRow=GroupKey & {label:string|null;lines:number;sites:number;manual:boolean;curated:boolean};
export type Assignment={kind:"assign";groups:GroupKey[];target:string;confirm?:string};

export async function listGroups(tx:TransactionSql,org:string){
  return tx<GroupRow[]>`with observed as (
    select source_key,erp_fields->>'materialGroup' group_code,max(erp_fields->>'groupName') label,
      count(*)::int as lines,count(distinct site_id)::int as sites
    from peran.purchase_order_lines where organization_id=${org} and not is_deleted
      and nullif(btrim(erp_fields->>'materialGroup'),'') is not null
    group by 1,2
  ), mapped as (select * from peran.group_destinations where organization_id=${org})
  select source_key as source,group_code as code,subcategory_id as leaf,label,
    coalesce(lines,0) as lines,coalesce(sites,0) as sites,coalesce(curated,false) curated,
    exists(select 1 from peran.classification_rules r where r.organization_id=${org}
      and r.source_profile=${manualPrefix}::text||coalesce(o.source_key,m.source_key)
      and r.source_label=coalesce(o.group_code,m.group_code)) as manual
  from observed o full join mapped m using(source_key,group_code)
  order by 1,2`;
}

export async function assignGroups(tx:TransactionSql,org:string,change:Assignment){
  const {groups,target,confirm}=change;
  if(change.kind!=="assign"||!Array.isArray(groups)||!groups.length||groups.length>500||
    typeof target!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(target))
    throw Error("INVALID_ENTRY");
  await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${org}::text,0))`;
  const [destination]=await tx`select s.id,s.revision leaf,c.revision branch,f.revision root from peran.subcategories s
    join peran.categories c on c.organization_id=s.organization_id and c.id=s.category_id
    join peran.families f on f.organization_id=c.organization_id and f.id=c.family_id
    where s.organization_id=${org} and s.id=${target} and not (s.archived or c.archived or f.archived)`;
  if(!destination)throw Error("INVALID_ENTRY");
  const rows=await listGroups(tx,org);
  const key=(g:GroupKey)=>JSON.stringify([g.source,g.code]);
  const selected=new Set(groups.map(key));
  const live=rows.filter(g=>selected.has(key(g)));
  if(live.length!==groups.length||groups.some(g=>!live.some(r=>key(r)===key(g)&&r.leaf===g.leaf)))throw Error("STALE_SEGMENT");
  const records=tx`jsonb_to_recordset(${JSON.stringify(live)}::text::jsonb) as g(source text,code text,leaf uuid)`;
  // An item has one catalogue classification. Keep explicit exceptions and mixed groups intact.
  const items=await tx`select i.id,i.revision,i.subcategory_id,
    bool_and(g.code is not null and (i.subcategory_id is null or i.subcategory_id is not distinct from g.leaf)) as eligible
    from peran.purchase_order_lines l join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    left join ${records} on g.source=l.source_key and g.code=l.erp_fields->>'materialGroup'
    where l.organization_id=${org} and not l.is_deleted and not i.archived and i.subcategory_id is distinct from ${target}::uuid
    group by i.id having bool_or(g.code is not null) order by i.id`;
  const eligible=items.filter(i=>i.eligible);
  const rules=await tx`select r.id,r.subcategory_id from peran.classification_rules r join ${records}
    on r.source_profile=${automaticPrefix}::text||g.source and r.source_label=g.code
    where r.organization_id=${org} and r.subcategory_id<>${target} order by r.id`;
  const additions=await tx`select g.source,g.code from ${records}
    where exists(select from peran.purchase_order_lines l where l.organization_id=${org} and l.source_key=g.source
      and l.erp_fields->>'materialGroup'=g.code and not l.is_deleted and l.item_id is null and l.source_item is null)
    and not exists(select from peran.classification_rules r where r.organization_id=${org} and r.source_label=g.code
      and r.source_profile in (${automaticPrefix}::text||g.source,${manualPrefix}::text||g.source)) order by 1,2`;
  const {createHash}=await import("node:crypto");
  const signature=createHash("sha256").update(JSON.stringify([org,destination,live,items,rules,additions])).digest("hex");
  const impact={items:eligible.length,protected:items.length-eligible.length,rules:rules.length+additions.length,signature};
  if(confirm===undefined)return impact;
  if(confirm!==signature)throw Error("STALE_SEGMENT");
  const changed=await tx`update peran.items i set subcategory_id=${target}
    from jsonb_to_recordset(${JSON.stringify(eligible)}::text::jsonb) a(id uuid,revision integer)
    where i.organization_id=${org} and i.id=a.id and i.revision=a.revision returning i.id`;
  if(changed.length!==eligible.length)throw Error("STALE_SEGMENT");
  const revised=await tx`update peran.classification_rules set subcategory_id=${target}
    where organization_id=${org} and id=any(${rules.map(r=>r.id)}::uuid[]) returning id`;
  if(revised.length!==rules.length)throw Error("STALE_SEGMENT");
  if(additions.length)await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
    select ${org},${automaticPrefix}::text||a.source,a.code,${target}
    from jsonb_to_recordset(${JSON.stringify(additions)}::text::jsonb) a(source text,code text)`;
  await tx`insert into peran.group_destinations(organization_id,source_key,group_code,subcategory_id,curated)
    select ${org},g.source,g.code,${target},true from ${records}
    on conflict(organization_id,source_key,group_code) do update set subcategory_id=excluded.subcategory_id,curated=true`;
  return impact;
}
