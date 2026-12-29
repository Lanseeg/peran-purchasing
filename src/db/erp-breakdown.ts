import type {TransactionSql} from "postgres";
import {dimensions} from "../imports/models.ts";
export type Dimension=typeof dimensions[number];
export async function breakdown(tx:TransactionSql,org:string,field:Dimension,year:number|null,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))throw Error("INVALID_ORDER");
  if(!dimensions.includes(field) || (year!==null && (!Number.isInteger(year)||year<1||year>9999)))throw Error("INVALID_ORDER");
  const years=await tx<{year:number}[]>`select distinct extract(year from ordered_on)::int as year
    from peran.purchase_orders where organization_id=${org} order by year desc`;
  const group=field==="currency"?tx`o.currency`:field==="site"?tx`case when s.code=s.name then s.code else s.code||' · '||s.name end`:field==="vendor"?tx`v.code`:
    field==="item"?tx`l.source_item`:field==="unit"?tx`l.order_unit`:tx`l.erp_fields->>${field}::text`;
  // Just after a bulk load, row estimates can still describe an empty catalogue.
  // Keep the planner preference local to this reporting transaction.
  await tx`set local enable_nestloop = off`;
  const rows=await tx<{label:string|null;currency:string;amount:string;lines:number;deleted:number;eur:string|null}[]>`
    with base as (
      select ${group} label,o.currency,l.is_deleted,l.net_amount,
        case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end eur
      from peran.purchase_orders o
      join peran.purchase_order_lines l on l.order_id=o.id and l.organization_id=o.organization_id
      join peran.sites s on s.id=l.site_id and s.organization_id=o.organization_id
      join peran.suppliers v on v.id=o.supplier_id and v.organization_id=o.organization_id
      where o.organization_id=${org}
        ${plant?tx`and l.site_id::text=${plant}`:tx``}
      ${year===null?tx``:tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`}
    )
    select label,currency,count(*) filter(where not is_deleted)::int as lines,
      count(*) filter(where is_deleted)::int as deleted,
      sum(case when is_deleted then 0 else net_amount end)::text as amount,
      case when count(*) filter(where not is_deleted and eur is null)=0
        then sum(case when is_deleted then 0 else eur end)::text end as eur
    from base group by label,currency order by label,currency`;
  return {years:years.map(y=>y.year),rows};
}
