import {spendRules} from "./spend-rules.ts";
import type {TransactionSql} from "postgres";
import {aggregate,type Level} from "../app/kraljic.ts";

export type MatrixResult=Awaited<ReturnType<typeof matrix>>;
export async function matrix(tx:TransactionSql,org:string,level:Level,year:number|null,category:string|null,currency:string,erp=false,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))throw Error("INVALID_ORDER");
  if(!["item","category"].includes(level) || !["EUR","USD","GBP","CNY","JPY","CHF"].includes(currency) ||
    (year!==null && (!Number.isInteger(year)||year<1||year>9999)) ||
    (category!==null && (level!=="item"||typeof category!=="string"||category.length>40||!category)))
    throw Error("INVALID_ORDER");
  if(erp)currency="EUR";
  await tx`set local enable_nestloop=off`;
  const years=await tx<{year:number}[]>`select distinct extract(year from o.ordered_on)::int as year
    from peran.purchase_orders o where o.organization_id=${org} and exists (
      select 1 from peran.purchase_order_lines l where l.organization_id=o.organization_id and l.order_id=o.id and not l.is_deleted)
    order by year desc`;
  const item=level==="item"?tx`i.code,i.name`:tx`null::text as code,''::text as name`;
  const rows=await tx`
    with rates as (
      select distinct on (period_start,quote_currency) period_start,quote_currency,units_per_base rate
      from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency='EUR'
      order by period_start,quote_currency,recorded_at desc
    ), amounts as (
      select o.supplier_id,l.item_id,o.currency,coalesce(i.subcategory_id,cr.subcategory_id,ar.subcategory_id) sub_id,
        case when count(*) filter(where o.currency<>'EUR' and l.erp_fields->>'eur' is null)=0
          then sum(case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end) end export_amount,date_trunc('year',o.ordered_on::timestamp)::date yr,sum(l.net_amount) amount
      from peran.purchase_orders o join peran.purchase_order_lines l
        on l.organization_id=o.organization_id and l.order_id=o.id
      left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
      ${spendRules(tx)}
      where o.organization_id=${org} and not l.is_deleted
        ${plant?tx`and l.site_id::text=${plant}`:tx``}
        ${year===null?tx``:tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`}
      group by 1,2,3,4,6,(l.erp_fields->>'eur' is null)
    ), valued as (
      select a.*,case when ${erp} and export_amount is not null then export_amount when currency=${currency} then amount else amount /
        (case when currency='EUR' then 1 else r.rate end) *
        (case when ${currency}::text='EUR' then 1 else d.rate end) end cost
      from amounts a left join rates r on r.period_start=a.yr and r.quote_currency=a.currency
      left join rates d on d.period_start=a.yr and d.quote_currency=${currency}
    )
    select ${item},coalesce(c.id,f.id)::text category,concat_ws(' · ',f.name,c.name) label,s.code supplier,s.name vendor,s.archived,
      round(sum(a.cost),6)::text amount,count(*) filter(where cost is null)::int missing
    from valued a join peran.suppliers s on s.organization_id=${org} and s.id=a.supplier_id
    left join peran.items i on i.organization_id=${org} and i.id=a.item_id
    left join peran.classification_targets b on b.organization_id=${org} and b.id=a.sub_id
    left join peran.categories c on c.organization_id=${org} and c.id=b.category_id
    left join peran.families f on f.organization_id=${org} and f.id=b.family_id
    ${category===null?tx``:tx`where coalesce(c.id,f.id)::text=${category}`}
    group by 1,2,3,4,5,6,7`;
  const gap=rows.some(r=>r.missing>0);
  const portfolio=aggregate(gap?[]:rows.map(r=>({item:r.code,name:r.name,category:r.category,label:r.label,
    supplier:r.supplier,vendor:r.vendor,archived:r.archived,amount:Number(r.amount)})),level);
  return {years:years.map(v=>v.year),gap,portfolio};
}
