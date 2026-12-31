import {createHash} from "node:crypto";
import {listGroups,assignGroups,type Assignment} from "./group-destinations.ts";
import {manualPrefix,automaticPrefix,lineProfile,vendorPrefix,textPrefix,spendRules,classificationId} from "./spend-rules.ts";
import type {TransactionSql} from "postgres";
type Org={id:string;role:string};
type Change=Assignment
  | {kind:"fallback";by:"vendor"|"text";line:string;phrase:string;leaf:string;confirm?:string}
  | {kind:"lines";ids:string[];current?:(string|null)[];leaf:string}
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
    if(change.kind==="fallback"){
      const {by,line,phrase,leaf,confirm}=change;
      if(!["vendor","text"].includes(by)||typeof line!=="string"||typeof leaf!=="string"||
        typeof phrase!=="string"||phrase.length>160||by==="text"&&phrase.trim().length<2)throw Error("INVALID_ENTRY");
      await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${id}::text,0))`;
      const [origin]=await tx`select l.source_key,po.supplier_id,lower(${phrase.trim()}::text) as phrase
        from peran.purchase_order_lines l join peran.purchase_orders po on po.organization_id=l.organization_id and po.id=l.order_id
        join peran.classification_targets b on b.organization_id=l.organization_id and b.id=${leaf} and not b.archived
        where l.organization_id=${id} and l.id=${line} and not l.is_deleted and nullif(btrim(l.erp_fields->>'materialGroup'),'') is null`;
      if(!origin)throw Error("INVALID_ENTRY");
      const profile=(by==="vendor"?vendorPrefix:textPrefix)+origin.source_key;
      const label=by==="vendor"?origin.supplier_id:origin.phrase;
      const [preview]=await tx`select count(*)::int as matches,count(*) filter(where fr.previous)::int as replaced,
          md5(string_agg(l.id::text,',' order by l.id)) digest
        from peran.purchase_order_lines l left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
        ${spendRules(tx,{org:id,profile,label,leaf})}
        where l.organization_id=${id} and fr.proposed and i.subcategory_id is null and lr.id is null
          and cr.id is null and ar.id is null and not exists(select from peran.classification_rules
            where organization_id=${id} and source_profile=${profile} and source_label=${label})`;
      const signature=createHash("sha256").update(JSON.stringify([id,profile,label,leaf,preview])).digest("hex");
      if(confirm===undefined)return {preview:{matches:Number(preview.matches),replaced:Number(preview.replaced),signature}};
      if(!preview.matches||confirm!==signature)throw Error("STALE_SEGMENT");
      await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
        values(${id},${profile},${label},${leaf})`;
    }else if(change.kind==="lines"){
      const {ids,leaf,current}=change;
      const uuid=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
      if(!uuid(leaf)||!Array.isArray(ids)||!ids.length||ids.length>500||!ids.every(uuid)||new Set(ids).size!==ids.length)
        throw Error("INVALID_ENTRY");
      await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${id}::text,0))`;
      if(current!==undefined&&(!Array.isArray(current)||current.length!==ids.length||current.some(v=>v!==null&&!uuid(v))))
        throw Error("INVALID_ENTRY");
      // A reassignment must still refer to the branch displayed for this exact line.
      const expected=ids.map((line,i)=>({line,previous:current?.[i]??null}));
      const rows=await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
        select l.organization_id,${lineProfile},l.id::text,b.id from peran.purchase_order_lines l
        join peran.classification_targets b on b.organization_id=l.organization_id and b.id=${leaf} and not b.archived
        left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
        ${spendRules(tx)}
        join jsonb_to_recordset(${JSON.stringify(expected)}::text::jsonb) prior(line uuid,previous uuid) on prior.line=l.id
        where l.organization_id=${id} and not l.is_deleted
          and (prior.previous is null or l.item_id is null)
          and ${classificationId(tx)} is not distinct from prior.previous
        on conflict(organization_id,source_profile,source_label) do update set subcategory_id=excluded.subcategory_id
          where peran.classification_rules.subcategory_id is distinct from excluded.subcategory_id
        returning id`;
      if(rows.length!==ids.length)throw Error("STALE_SEGMENT");
    }else if(change.kind==="remove"){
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
  const rules=await tx<{id:string;source:string;group:string;leaf:string}[]>`select r.id,r.source_profile as source,
    coalesce(v.name||' · '||v.code,l.source_key||' · '||o.order_number||' / '||l.line_no,r.source_label) as "group",r.subcategory_id leaf
    from peran.classification_rules r
    left join peran.purchase_order_lines l on r.source_profile=${lineProfile} and l.organization_id=r.organization_id
      and l.id=case when r.source_profile=${lineProfile} and r.source_label ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then r.source_label::uuid end
    left join peran.suppliers v on v.organization_id=r.organization_id and r.source_profile like 'spend:material:vendor:%' and v.id::text=r.source_label
    left join peran.purchase_orders o on o.organization_id=l.organization_id and o.id=l.order_id
    where r.organization_id=${id} and r.source_profile like 'spend:material:%' order by r.source_label`;
  const bindings=await tx<{source:string;code:string;leaf:string}[]>`select source_key as source,group_code as code,subcategory_id as leaf
    from peran.group_destinations where organization_id=${id}`;
  return {bindings,writable,rules:rules.map(r=>{
    const automatic=r.source.startsWith(automaticPrefix);
    const vendor=r.source.startsWith(vendorPrefix),text=r.source.startsWith(textPrefix);
    return {...r,vendor,text,line:r.source===lineProfile,automatic,source:r.source.slice((vendor?vendorPrefix:text?textPrefix:automatic?automaticPrefix:manualPrefix).length)};
  })};
}
