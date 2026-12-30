import type {TransactionSql} from "postgres";
import {spendRules} from "./spend-rules.ts";

export type Footprint={external_code?:string|null;money?:{iso:string;amount:number;eur:number|null;budget:number|null}[]|null;location:string|null;revision:number|null;leaf:string;site:string|null;source:string;lines:number;kind:"item"|"supplier"|"document"|"branch";code:string;name:string;id:string};
export async function footprint(tx:TransactionSql,org:string,year?:number,plant?:string,currency?:string){
  const target=currency&&["EUR","USD","GBP","CNY","JPY","CHF"].includes(currency)?currency:"EUR";
  if(year!=null&&(!Number.isInteger(year)||year<1900||year>2200)||plant&& !/^[a-f0-9-]{36}$/.test(plant))throw Error("TECH_INVALID");
  return tx<Footprint[]>`with base as (
    select coalesce(i.subcategory_id,cr.subcategory_id,ar.subcategory_id) leaf,l.site_id site,l.source_key source,l.item_id,l.source_item,o.supplier_id,
      o.currency,l.net_amount,date_trunc('year',o.ordered_on::timestamp)::date yr,
      case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end eur
    from peran.purchase_order_lines l join peran.purchase_orders o on o.organization_id=l.organization_id and o.id=l.order_id
    left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    ${spendRules(tx)}
    where l.organization_id=${org} and not l.is_deleted
    ${plant?tx`and l.site_id=${plant}`:tx``}
    ${year?tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`:tx``}
  ), grouped as (
    select leaf,site,source,currency,yr,count(*) lines,sum(net_amount) amount,
      case when bool_and(eur is not null) then sum(eur) end eur
    from base where leaf is not null group by 1,2,3,4,5,(eur is null)
  ), rates as (
    select distinct on (period_start,quote_currency) period_start,quote_currency,units_per_base rate
    from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency='EUR'
    order by period_start,quote_currency,recorded_at desc
  ), valued as (
    select g.*,case when ${target}::text='EUR' and eur is not null then eur when currency=${target} then amount
      else amount / (case when currency='EUR' then 1 else r.rate end)
        * (case when ${target}::text='EUR' then 1 else d.rate end) end budget
    from grouped g left join rates r on r.period_start=g.yr and r.quote_currency=g.currency
      left join rates d on d.period_start=g.yr and d.quote_currency=${target}
  ), refs as (
    select leaf,site,source,'branch' kind,leaf id,sum(lines)::int lines,
      jsonb_agg(jsonb_build_object('iso',currency,'amount',amount,'eur',eur,'budget',budget)) money
    from valued group by 1,2,3
    union all select distinct leaf,site,source,'supplier',supplier_id,0,null::jsonb from base
    union all select distinct leaf,site,source,'item',item_id,0,null::jsonb from base where item_id is not null
    union all select distinct b.leaf,b.site,b.source,'document',d.document_id,0,null::jsonb from base b
      join peran.item_documents d on d.organization_id=${org} and d.item_id=b.item_id
    union all select subcategory_id,null::uuid,'','item',id,0,null::jsonb from peran.items where organization_id=${org} and not archived
  )
  select r.*,refs_by_item.external_code,p.code as location,case when not i.archived then i.revision end revision,coalesce(i.code,s.code,d.code,'') code,coalesce(i.name,s.name,d.title,'') name from refs r
    left join peran.sites p on p.organization_id=${org} and p.id=r.site
    left join peran.items i on r.kind='item' and i.organization_id=${org} and i.id=r.id
    -- Use only visible lines. A single row per item preserves counts and totals.
    left join (
      select item_id,min(source_item) external_code from base
      where item_id is not null and nullif(btrim(source_item),'') is not null
      group by item_id having min(source_item)=max(source_item)
    ) refs_by_item on refs_by_item.item_id=i.id
    left join peran.suppliers s on r.kind='supplier' and s.organization_id=${org} and s.id=r.id
    left join peran.technical_documents d on r.kind='document' and d.organization_id=${org} and d.id=r.id
    where r.leaf is not null and (r.kind<>'document' or not d.archived) order by code`;
}
