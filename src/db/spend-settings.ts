import {listGroups,assignGroups,type Assignment} from "./group-destinations.ts";
import {manualPrefix,automaticPrefix} from "./spend-rules.ts";
import type {TransactionSql} from "postgres";
type Org={id:string;role:string};
type Change=Assignment
  | {kind:"add";source:string;group:string;leaf:string}
  | {kind:"remove";id:string}
  | {kind:"rate";currency:string;year:number;rate:string;previous:string|null};
const demo="dd08d32b-78fb-4666-a68d-5b63a633c701";
export async function spendSettings(tx:TransactionSql,org:Org,section:"rules"|"rates"|"destinations",change?:Change){
  const id=org.id;
  const writable=id!==demo && ["admin","buyer"].includes(org.role);
  if(change&&!writable)throw Error("DENIED");
  if(section==="destinations"){
    const impact=change?.kind==="assign"?await assignGroups(tx,id,change):undefined;
    return {writable,impact,groups:await listGroups(tx,id)};
  }
  if(section==="rates"){
    const admin=writable && org.role==="admin";
    const delegated=writable && !!(await tx`select 1 from peran.fx_delegations where organization_id=${id} and user_id=auth.uid()`).length;
    if(change){
      if(change.kind!=="rate")throw Error("INVALID_ENTRY");
      const {year,rate,currency,previous}=change;
      if((!admin&&!delegated) || !Number.isInteger(year)||year<1900||year>2200||
        typeof rate!=="string"||!/^\d{1,16}([.]\d{1,12})?$/.test(rate)||+rate<=0||
        typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency)||currency==="EUR")throw Error("INVALID_ENTRY");
      await tx`select pg_advisory_xact_lock(hashtextextended('budget:'||${id}::text,0))`;
      if(admin)await tx`insert into peran.fx_settings(organization_id,base_currency) values(${id},'EUR') on conflict do nothing`;
      const [old]=await tx`select id from peran.fx_rates where organization_id=${id} and base_currency='EUR'
        and quote_currency=${currency} and kind='budget' and period_start=make_date(${year},1,1) order by recorded_at desc limit 1`;
      if((old?.id??null)!==previous)throw Error("INVALID_ENTRY");
      await tx`insert into peran.fx_rates(organization_id,base_currency,quote_currency,kind,period_start,units_per_base)
        values(${id},'EUR',${currency},'budget',make_date(${year},1,1),${rate})`;
    }
    const [base]=await tx`select base_currency from peran.fx_settings where organization_id=${id}`;
    const currencies=await tx`select distinct currency from peran.purchase_orders where organization_id=${id} and currency<>'EUR'`;
    const rates=await tx<{id:string;currency:string;year:number;rate:string}[]>`select distinct on(period_start,quote_currency)
      id,quote_currency currency,extract(year from period_start)::int as "year",trim_scale(units_per_base)::text rate
      from peran.fx_rates where organization_id=${id} and kind='budget' and base_currency='EUR'
      order by period_start desc,quote_currency,recorded_at desc`;
    const usage=await tx<{currency:string;year:number;needsEur:boolean}[]>`
      select o.currency,extract(year from o.ordered_on)::int as year,
        bool_or(o.currency<>'EUR' and l.erp_fields->>'eur' is null) as "needsEur"
      from peran.purchase_orders o join peran.purchase_order_lines l
        on l.order_id=o.id and l.organization_id=o.organization_id
      where o.organization_id=${id} and not l.is_deleted
      group by 1,2 order by 2 desc,1`;
    return {rates,usage,currencies:currencies.map(r=>String(r.currency)),editable:base?base.base_currency==="EUR"&&(admin||delegated):admin};
  }
  if(section!=="rules")throw Error("INVALID_ENTRY");
  if(change){
    if(change.kind==="remove"){
      const rows=await tx`delete from peran.classification_rules where organization_id=${id} and id=${change.id}
        and source_profile like 'spend:material:%' returning id`;
      if(!rows.length)throw Error("DENIED");
    }else{
      if(change.kind!=="add")throw Error("INVALID_ENTRY");
      const {source,group,leaf}=change;
      if(typeof source!=="string"||typeof group!=="string"||!group.trim())throw Error("INVALID_ENTRY");
      const rows=await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
        select ${id},${manualPrefix+source},${group},b.id from peran.classification_targets b
        where b.id=${leaf} and b.organization_id=${id} and not b.archived
        and exists(select from peran.purchase_order_lines l left join peran.items i on i.id=l.item_id
          where l.organization_id=${id} and l.source_key=${source} and l.erp_fields->>'materialGroup'=${group}
          and not l.is_deleted and i.subcategory_id is null) returning id`;
      if(!rows.length)throw Error("INVALID_ENTRY");
    }
  }
  const rules=await tx<{id:string;source:string;group:string;leaf:string}[]>`select id,source_profile as source,
    source_label as "group",subcategory_id leaf from peran.classification_rules where organization_id=${id}
    and source_profile like 'spend:material:%' order by source_label`;
  const bindings=await tx<{source:string;code:string;leaf:string}[]>`select source_key as source,group_code as code,subcategory_id as leaf
    from peran.group_destinations where organization_id=${id}`;
  return {bindings,writable,rules:rules.map(r=>{
    const automatic=r.source.startsWith(automaticPrefix);
    return {...r,automatic,source:r.source.slice((automatic?automaticPrefix:manualPrefix).length)};
  })};
}
