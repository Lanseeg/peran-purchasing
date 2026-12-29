import type { TransactionSql } from "postgres";

export type Assessment = {turnover:string|null; currency:string; attraction:number|null; grades:string; revision:number};
export type Insights = Awaited<ReturnType<typeof review>>;
function invalid():never {throw Error("INVALID_SUPPLIER");}

export async function review(tx:TransactionSql, org:string, code:string, year:number, change?:Assessment,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))invalid();
  if(typeof code!=="string" || !code || !Number.isInteger(year) || year<1900 || year>2200) invalid();
  const [s]=await tx`select id,archived from peran.suppliers where organization_id=${org} and code=${code}`;
  if(!s) throw Error("DENIED");
  if(change!==undefined){
    if(!change || s.archived) invalid();
    const {turnover,currency,attraction,grades,revision}=change;
    if((turnover!==null && (typeof turnover!=="string" || !/^\d{1,20}(\.\d{1,2})?$/.test(turnover) || Number(turnover)<=0)) ||
      !["EUR","USD","GBP"].includes(currency) || !Number.isSafeInteger(revision) || revision<0 ||
      (attraction!==null && (!Number.isInteger(attraction) || attraction<0 || attraction>10)) ||
      typeof grades!=="string" || !/^[ABCD-]{12}$/.test(grades)) invalid();
    const result=revision===0 ?
      await tx`insert into peran.supplier_reviews(organization_id,supplier_id,fiscal_year,turnover,currency,attraction,grades)
        values(${org},${s.id},${year},${turnover},${currency},${attraction},${grades}) on conflict do nothing returning revision` :
      await tx`update peran.supplier_reviews set turnover=${turnover},currency=${currency},attraction=${attraction},
        grades=${grades},revision=revision+1 where organization_id=${org} and supplier_id=${s.id}
        and fiscal_year=${year} and revision=${revision} returning revision`;
    if(!result.length) throw Error("STALE_SUPPLIER");
  }
  const [saved]=await tx<Assessment[]>`select turnover::text,currency,attraction,grades,revision from peran.supplier_reviews
    where organization_id=${org} and supplier_id=${s.id} and fiscal_year=${year}`;
  const assessment:Assessment=saved??{turnover:null,currency:"EUR",attraction:null,grades:"------------",revision:0};
  const target=assessment.currency;
  const [stats]=await tx<{spend:string|null;share:string|null;dependency:string|null;lines:number;missing:number}[]>`
    with rates as (
      select distinct on (quote_currency) quote_currency,units_per_base rate from peran.fx_rates
      where organization_id=${org} and kind='budget' and base_currency='EUR' and period_start=make_date(${year},1,1)
      order by quote_currency,recorded_at desc
    ), totals as (
      select o.supplier_id=${s.id} own,o.currency,sum(l.net_amount) amount,count(*) n,
        case when count(l.erp_fields->>'eur')=count(*) then sum((l.erp_fields->>'eur')::numeric) end exported
      from peran.purchase_orders o join peran.purchase_order_lines l on l.organization_id=o.organization_id and l.order_id=o.id
      where o.organization_id=${org} and not l.is_deleted ${plant?tx`and l.site_id::text=${plant}`:tx``} and o.ordered_on>=make_date(${year},1,1)
        and o.ordered_on<make_date(${year+1},1,1) group by 1,2
    ), valued as (
      select own,n,case when currency=${target} then amount else
        coalesce(exported,amount/(case when currency='EUR' then 1 else r.rate end))*(case when ${target}::text='EUR' then 1 else d.rate end) end v
      from totals left join rates r on r.quote_currency=currency left join rates d on d.quote_currency=${target}
    ), agg as (
      select coalesce(sum(n) filter(where own),0)::int lines,count(*) filter(where v is null)::int missing,
        case when count(*) filter(where own and v is null)=0 then sum(v) filter(where own) end purchases,sum(v) total from valued
    ) select lines,missing,round(purchases,2)::text spend,
      case when missing=0 and total>0 then round(100*purchases/total,3)::text end share,
      round(100*purchases/${assessment.turnover}::numeric,3)::text dependency from agg`;
  const erp=await tx<Record<string,string|null>[]>`select e.source_key,e.external_code,s.code site,e.street,e.postcode,e.city,e.country,
    e.email,e.phone,e.vat,e.industry,e.terms,e.incoterm,e.observed_at::date::text observed
    from peran.supplier_erp e join peran.sites s on s.id=e.site_id and s.organization_id=e.organization_id
    where e.organization_id=${org} and e.supplier_id=${s.id} ${plant?tx`and e.site_id::text=${plant}`:tx``} order by e.source_key,s.code,e.external_code`;
  const years=await tx<{year:number}[]>`
    select distinct extract(year from ordered_on)::int as year from peran.purchase_orders
      where organization_id=${org} and supplier_id=${s.id}
    union select fiscal_year from peran.supplier_reviews where organization_id=${org} and supplier_id=${s.id}`;
  const [last]=await tx`select extract(year from max(o.ordered_on))::int as year from peran.purchase_orders o
    where o.organization_id=${org} and o.supplier_id=${s.id} and exists(select from peran.purchase_order_lines l
      where l.organization_id=o.organization_id and l.order_id=o.id and not l.is_deleted ${plant?tx`and l.site_id::text=${plant}`:tx``})`;
  return {assessment,stats,erp,latest:last.year as number|null,years:years.map(row=>row.year)};
}

export type ReviewRow={code:string;name:string;grades:string;previous:string|null};

// No sales, contact details or inactive suppliers in the annual worklist.
export async function reviewBoard(tx:TransactionSql,org:string,year:number,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))invalid();
  if(!Number.isInteger(year)||year<1900||year>2200)invalid();
  const rows=await tx<ReviewRow[]>`
    select s.code,s.name,coalesce(r.grades,'------------') grades,p.grades previous
    from peran.suppliers s
    left join peran.supplier_reviews r on r.organization_id=s.organization_id
      and r.supplier_id=s.id and r.fiscal_year=${year}
    left join peran.supplier_reviews p on p.organization_id=s.organization_id
      and p.supplier_id=s.id and p.fiscal_year=${year-1}
    where s.organization_id=${org} and not s.archived
    ${plant?tx`and exists(select 1 from peran.purchase_orders o join peran.purchase_order_lines l
      on l.organization_id=o.organization_id and l.order_id=o.id
      where o.organization_id=s.organization_id and o.supplier_id=s.id and not l.is_deleted
        and l.site_id::text=${plant} and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1))`:tx``}
    order by s.name,s.code`;
  const years=await tx<{year:number}[]>`
    select distinct fiscal_year as year from peran.supplier_reviews where organization_id=${org}
    union select distinct extract(year from ordered_on)::int from peran.purchase_orders where organization_id=${org}`;
  return {rows,years:years.map(y=>y.year)};
}
