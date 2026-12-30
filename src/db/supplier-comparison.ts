import type {TransactionSql} from "postgres";
import {score} from "../app/supplier-score.ts";

export type Comparison = Awaited<ReturnType<typeof compareSuppliers>>;

export async function compareSuppliers(tx:TransactionSql, org:string, year:number|null, currency:string, erp:boolean,plant?:string) {
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))throw Error("INVALID_ORDER");
  if (!["EUR","USD","GBP","CNY","JPY","CHF"].includes(currency) ||
      (year!==null && (!Number.isInteger(year) || year<1 || year>9999))) throw Error("INVALID_ORDER");
  if (erp) currency="EUR";
  const dates=await tx<{year:number}[]>`select distinct extract(year from o.ordered_on)::int as year
    from peran.purchase_orders o where o.organization_id=${org} and exists (
      select 1 from peran.purchase_order_lines l where l.organization_id=o.organization_id
        and l.order_id=o.id and not l.is_deleted) order by year desc`;
  const years=dates.map(d=>d.year);
  const selected=year??years[0]??null;
  if (selected===null || !years.includes(selected)) return {years,year:selected,gap:false,rows:[]};

  // Group by supplier and order currency before joining the annual assessment.
  // Exposure uses the review's own currency and budget rates, as on the supplier card.
  const data=await tx<{code:string;name:string;archived:boolean;orders:number;amount:string|null;
    dependency:string|null;attraction:number|null;grades:string|null}[]>`
    with rates as (
      select distinct on (quote_currency) quote_currency,units_per_base rate
      from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency='EUR'
        and period_start=make_date(${selected},1,1) order by quote_currency,recorded_at desc
    ), totals as (
      select o.supplier_id,o.currency,count(distinct o.id) orders,sum(l.net_amount) amount,
        sum(case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end) exported,
        sum(l.net_amount) filter(where o.currency<>'EUR' and l.erp_fields->>'eur' is null) uncovered
      from peran.purchase_orders o join peran.purchase_order_lines l
        on l.organization_id=o.organization_id and l.order_id=o.id
      where o.organization_id=${org} and not l.is_deleted
        ${plant?tx`and l.site_id::text=${plant}`:tx``} and o.ordered_on>=make_date(${selected},1,1)
        and o.ordered_on<make_date(${selected+1},1,1)
      group by o.supplier_id,o.currency
    ), valued as (
      select a.supplier_id,a.orders,
        case when ${erp} then fx.consolidated when a.currency=${currency} then a.amount else
          a.amount/(case when a.currency='EUR' then 1 else r.rate end)*
          (case when ${currency}::text='EUR' then 1 else d.rate end) end cost,
        case when a.currency=v.currency then a.amount else
          fx.consolidated*
          (case when v.currency='EUR' then 1 else b.rate end) end reviewed
      from totals a left join rates r on r.quote_currency=a.currency
      cross join lateral (select coalesce(a.exported,0)+case when a.uncovered is null then 0 else a.uncovered/r.rate end consolidated) fx
      left join rates d on d.quote_currency=${currency}
      left join peran.supplier_reviews v on v.organization_id=${org} and v.supplier_id=a.supplier_id
        and v.fiscal_year=${selected}
      left join rates b on b.quote_currency=v.currency
    ), sums as (
      select supplier_id,sum(orders)::int orders,
        case when count(cost)=count(*) then sum(cost) end amount,
        case when count(reviewed)=count(*) then sum(reviewed) end purchases
      from valued group by supplier_id
    )
    select s.code,s.name,s.archived,a.orders,a.amount::text,
      round(100*a.purchases/v.turnover,3)::text dependency,v.attraction,v.grades
    from sums a join peran.suppliers s on s.organization_id=${org} and s.id=a.supplier_id
    left join peran.supplier_reviews v on v.organization_id=${org} and v.supplier_id=a.supplier_id
      and v.fiscal_year=${selected}
    order by a.amount desc,s.code`;
  const gap=data.some(r=>r.amount===null);
  const rows=gap?[]:data.map(({grades,amount,dependency,...row})=>({
    ...row,amount:Number(amount),dependency:dependency===null?null:Number(dependency),
    rating:grades===null?null:score(grades)
  }));
  return {years,year:selected,gap,rows};
}
