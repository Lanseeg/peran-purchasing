import {branchScope} from "./branch-scope.ts";
import {spendRules} from "./spend-rules.ts";
import { checkFocus, type Focus } from "./purchasing.ts";
import type { TransactionSql } from "postgres";

type ReceiptState = "none"|"partial"|"complete"|"excess"|"review";
type QuantitySummary = {unit:string;ordered:string;received:string|null;remaining:string|null;excess:string|null;review:number};
export type OrderFilter = {
  plant?:string;withoutItem?:boolean;family?:string;category?:string;sub?:string;treeParent?:string;
  valuation?:"erp"|"budget";
  priceCheck?:"all"|"above"|"below"|"equal"|"unknown"|"variance";
  department?:string;
  scenario?:boolean;alert?:"all"|"late"|"variance";
  delivery?:"all"|"open"|ReceiptState;
  query:string;year:string;currency:string;status:"all"|"missing"|"unlinked";page:number;
  order?:{source:string;number:string};
};
type Line = {
  convertedAmount:string|null;
  department:string;id:string;source:string;number:string;line:number;date:string;supplier:string;vendor:string;
  archived:boolean|null;site:string;projectNo:string|null;acceptedOn:string|null;statisticalOn:string|null;deliveredOn:string|null;infoRecord:string|null;raw:string|null;description:string|null;code:string|null;name:string|null;
  qty:string;unit:string;amount:string;currency:string;price:string|null;per:number|null;uom:string|null;
  state:ReceiptState;remaining:string|null;excess:string|null;
  reason:string|null;revision:number|null;impact:string|null;percent:string|null;
  erpOpen:string|null;erpDate:string|null;
  simulated:string|null;due:string|null;late:boolean;reference:string|null;variance:string|null;
  receipts:{qty:string;unit:string}[];
};
type Scope = {organization:string}|{demo:true};
export type OrderBook = Awaited<ReturnType<typeof orderBook>>;

// The demo scope is chosen server-side. Never take the organization from the incoming filter.
export async function orderBook(tx:TransactionSql,scope:Scope,input?:Partial<OrderFilter>, limit?:Focus) {
  const demo = "demo" in scope;
  const org = demo ? "dd08d32b-78fb-4666-a68d-5b63a633c701" : scope.organization;
  const query = typeof input?.query==="string" ? input.query.trim().slice(0,200) : "";
  const year = typeof input?.year==="string" && /^[1-9]\d{3}$/.test(input.year) ? input.year : "";
  const currency = typeof input?.currency==="string" && /^[A-Z]{3}$/.test(input.currency) ? input.currency : "";
  const status = input?.status==="missing" || input?.status==="unlinked" ? input.status : "all";
  const delivery = input?.delivery && ["none","partial","complete","excess","review","open"].includes(input.delivery)
    ? input.delivery : "all";
  const department = typeof input?.department==="string" && input.department.length<=64
    ? input.department : undefined;
  const priceCheck = input?.priceCheck && ["above","below","equal","unknown","variance"].includes(input.priceCheck)
    ? input.priceCheck : "all";
  const order = input?.order;
  if (order!==undefined && (!order || typeof order.source!=="string" || typeof order.number!=="string"))
    throw Error("INVALID_ORDER");
  const tenant = demo ? tx`o.organization_id=${org} and o.source_key='DEMO:100'
    and exists(select from peran.organizations where id=${org} and name='Hermin Co. · Démo Peran')`
    : tx`o.organization_id=${org}`;
  // Read-only overlay. One unique fixture per demo order line, never selected for a tenant.
  const scenario = demo && input?.scenario===true;
  const alert = scenario && (input?.alert==="late" || input?.alert==="variance") ? input.alert : "all";
  const fixtures = scenario ? tx`left join (values
      ('4520260014',10,0,10,0.90), ('4520260014',20,50,12,1.00),
      ('4520260024',10,0,30,1.00), ('4520260024',20,75,30,1.10),
      ('4520260034',10,125,10,1.00), ('4520260034',20,50,10,0.95),
      ('4520260044',10,100,10,1.00), ('4520260044',20,100,10,1.00),
      ('4520260054',10,100,10,1.00), ('4520260054',20,100,10,1.00)
    ) f(po,pos,pct,days,factor) on f.po=o.order_number and f.pos=l.line_no
    cross join lateral (select l.quantity*f.pct/100.0 as simulated,
      o.ordered_on+f.days as due,l.net_price*f.factor as reference) sim`
    : tx`cross join (select null::numeric simulated,null::date due,null::numeric reference) sim`;
  const {plant,family,category,sub,treeParent}=input??{};
  for(const id of [plant,family,category,sub,treeParent])if(id!==undefined&&(typeof id!=="string"||!id||id.length>40))throw Error("INVALID_ORDER");
  const classificationJoins=!order&&(family||category||sub||treeParent)?tx`
    ${spendRules(tx)}
    left join peran.classification_targets sg on sg.organization_id=l.organization_id and sg.id=coalesce(i.subcategory_id,cr.subcategory_id,ar.subcategory_id)`:tx``;
  const join = tx`from peran.purchase_orders o
    join peran.purchase_order_lines l on l.organization_id=o.organization_id
      and l.order_id=o.id and l.source_key=o.source_key
    join peran.suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
    join peran.sites p on p.organization_id=l.organization_id and p.id=l.site_id
    left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    left join peran.open_positions pos on pos.organization_id=l.organization_id and pos.line_id=l.id
    ${classificationJoins}
    ${fixtures}
    -- One aggregate per line, even with multiple receipts and reversals.
    cross join lateral (
      select case when count(*)=0 then coalesce((l.erp_fields->>'receivedQty')::numeric,0) else coalesce(sum(g.quantity) filter (where g.unit=l.order_unit),0) end as received,
        bool_or(g.unit<>l.order_unit) as mismatch
      from peran.goods_receipts g
      where g.organization_id=l.organization_id and g.source_key=l.source_key and g.line_id=l.id
    ) actual
    cross join lateral (select coalesce(sim.simulated,actual.received) as received,
      sim.simulated is null and actual.mismatch as mismatch) net
    cross join lateral (
      select case when net.mismatch or net.received<0 or l.quantity=0 then 'review'
        when net.received=0 then 'none' when net.received<l.quantity then 'partial'
        when net.received=l.quantity then 'complete' else 'excess' end as state
    ) receipt
    -- A PO has a date only. Use the last revision recorded by the end of that UTC day.
    -- Check validity AFTER choosing the revision: an expired replacement must not revive an old price.
    left join lateral (
      select t.* from peran.sourcing_terms t
      where t.organization_id=l.organization_id and t.site_id=l.site_id
        and t.item_id=l.item_id and t.supplier_id=o.supplier_id
        and t.recorded_at < ((o.ordered_on+1)::timestamp at time zone 'UTC')
      order by t.recorded_at desc,t.version desc limit 1
    ) term on true
    cross join lateral (select case
      when l.item_id is null then 'item'
      when l.net_price is null or l.quantity=0 or l.net_amount<0 or l.net_price<0 then 'price'
      when l.price_uom<>l.order_unit then 'unit'
      when sim.reference>0 then null
      when term.version is null then 'missing'
      when term.valid_until<o.ordered_on then 'expired'
      when term.qualification<>'approved' then 'approval'
      when term.currency<>o.currency then 'currency'
      when term.unit<>l.price_uom then 'unit'
      end as reason) check_price
    cross join lateral (select case when check_price.reason is null then
      coalesce(nullif(sim.reference,0),term.price*l.price_unit) end as ref) basis
    cross join lateral (select coalesce(sim.due < date '2026-10-31'
      and receipt.state in ('none','partial'),false) as late,
      l.net_price-basis.ref as variance) flags
    cross join lateral (select flags.variance*l.quantity/l.price_unit as impact) ppv
    where ${tenant} and not l.is_deleted`;
  const focus = checkFocus(limit);
  const filters = tx`
    ${priceCheck==="above" ? tx`and flags.variance>0` : priceCheck==="below" ? tx`and flags.variance<0` :
      priceCheck==="unknown" ? tx`and flags.variance is null` : priceCheck==="equal" ? tx`and flags.variance=0` :
      priceCheck==="variance" ? tx`and flags.variance<>0` : tx``}
    ${department===undefined ? tx`` : tx`and coalesce(l.department_code,'')=${department}`}
    ${alert==="late" ? tx`and flags.late` : alert==="variance" ? tx`and flags.variance<>0` : tx``}
    ${delivery==="all" ? tx`` : delivery==="open" ? tx`and receipt.state in ('none','partial')`
      : tx`and receipt.state=${delivery}`}
    ${input?.withoutItem===true?tx`and i.id is null`:tx``}
    ${plant?tx`and l.site_id::text=${plant}`:tx``}
    ${family?tx`and sg.family_id::text=${family}`:tx``}
    ${category?tx`and coalesce(sg.category_id::text,sg.family_id::text,'none')=${category}`:tx``}
    ${treeParent?tx`and sg.id in (select id from (${branchScope(tx,org,treeParent)}) as scope)`:tx``}
    ${sub?tx`and coalesce(sg.id::text,'none')=${sub}`:tx``}
    ${focus?.kind==="supplier" ? tx`and s.code=${focus.code}` : focus ? tx`and i.code=${focus.code}` : tx``}
    ${query ? tx`and strpos(lower(concat_ws(' ',o.order_number,s.code,s.name,l.description,
      l.source_item,l.erp_fields->>'infoRecord',i.code,i.name,p.code,p.name)),lower(${query}))>0` : tx``}
    ${year ? tx`and extract(year from o.ordered_on)=${Number(year)}` : tx``}
    ${currency ? tx`and o.currency=${currency}` : tx``}
    ${status==="missing" ? tx`and nullif(btrim(l.source_item),'') is null` :
      status==="unlinked" ? tx`and l.item_id is null` : tx``}`;
  // Opening one order shows all active lines, including those outside the original search.
  const where = order ? tx`${join} and o.source_key=${order.source} and o.order_number=${order.number}`
    : tx`${join} ${filters}`;
  const options = await tx<{year:string;currency:string}[]>`
    select distinct extract(year from o.ordered_on)::text as year,o.currency
    from peran.purchase_orders o where ${tenant} and exists (
      select 1 from peran.purchase_order_lines l where l.organization_id=o.organization_id
        and l.order_id=o.id and not l.is_deleted) order by year desc,o.currency`;
  // Sum non-negative differences per line. A surplus must never cancel another shortfall.
  const [settings] = await tx<{base:string}[]>`
    select base_currency as base from peran.fx_settings where organization_id=${org}`;
  const valuation=input?.valuation==="erp"?"erp":"budget";
  const base = valuation==="erp" ? "EUR" : settings?.base ?? null;
  const exported=valuation==="erp"
    ? tx`case when o.currency='EUR' then l.net_amount else nullif(l.erp_fields->>'eur','')::numeric end`
    : tx`null::numeric`;
  const rates=tx`
    select distinct on (period_start,quote_currency) period_start,quote_currency,units_per_base rate
    from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency=${base}
    order by period_start,quote_currency,recorded_at desc,id desc`;
  // Aggregate across all pages. Value receipts at the line price, capped at the ordered
  // quantity. Keep excess separate and suppress uncertain balances instead of guessing.
  type Group = QuantitySummary & {erp:boolean;checked:number;above:string|null;below:string|null;delta:string|null;
    currency:string;amount:string;orders:number;lines:number;
    department:string|null;converted:boolean;fulfilled:string|null;outstanding:string|null};
  const groups = await tx<Group[]>`
    with filtered as (
      select o.id,o.currency,date_trunc('year',o.ordered_on)::date yr,
        coalesce(l.department_code,'') dept,l.order_unit unit,l.quantity qty,
        net.received got,receipt.state,ppv.impact,l.net_amount amount,${exported} as export_amount,
        case when receipt.state<>'review' then
          l.net_amount*least(net.received,l.quantity)/nullif(l.quantity,0) end fulfilled
      ${where}
    ), rates as (${rates}), measured as (
      select f.*,bool_and(export_amount is not null) over () as erp,
        case when currency=${base} then 1 else r.rate end divisor
      from filtered f left join rates r on r.period_start=f.yr and r.quote_currency=f.currency
    ), valued as (
      -- Match Spend across the entire filtered selection, never mix ERP and budget on different pages.
      select *,case when erp then export_amount else amount/divisor end as cost,
        case when not erp then impact/divisor when currency='EUR' then impact
          when amount<>0 then impact*export_amount/amount when impact=0 then 0 end as converted_impact
      from measured
    ), summary as (
      select bool_and(erp) erp,currency,unit,dept as department,grouping(currency,unit)=3 as converted,
        count(distinct id)::int orders,count(*)::int lines,
        case when grouping(currency,unit)=3 then count(converted_impact) else count(impact) end::int checked,
        case when grouping(currency,unit)=3 then sum(greatest(converted_impact,0))
          else sum(greatest(impact,0)) end overage,
        case when grouping(currency,unit)=3 then sum(least(converted_impact,0))
          else sum(least(impact,0)) end underage,
        sum(qty)::text ordered,count(*) filter(where state='review')::int review,
        case when bool_and(state<>'review') then sum(got)::text end received,
        case when bool_and(state<>'review') then sum(greatest(qty-got,0))::text end remaining,
        case when bool_and(state<>'review') then sum(greatest(got-qty,0))::text end excess,
        case when grouping(currency,unit)=3 then
          case when bool_and(cost is not null) then round(sum(cost),2) end
          else sum(amount) end total,
        case when bool_and(state<>'review') then
          case when grouping(currency,unit)=3 then round(sum(cost*least(got,qty)/nullif(qty,0)),2)
            else round(sum(fulfilled),2) end end matched
      from valued group by grouping sets ((currency),(unit),(dept,currency),(dept,unit),(),(dept))
    )
    select *,case when checked>0 then round(overage,2)::text end above,
      case when checked>0 then round(underage,2)::text end below,
      case when checked>0 then round(overage+underage,2)::text end delta,
      total::text amount,matched::text fulfilled,(round(total,2)-matched)::text outstanding
    from summary where lines>0 and total is not null order by department,currency,unit`;
  const overall = groups.filter(g=>g.department===null);
  const totals = overall.filter(g=>g.currency).map(({currency,amount,orders,lines})=>({currency,amount,orders,lines}));
  const quantities = overall.filter(g=>g.unit).map(({unit,ordered,received,remaining,excess,review})=>
    ({unit,ordered,received,remaining,excess,review}));
  const erp=overall.some(g=>g.erp);
  const canConvert = overall.some(g=>g.converted);
  function values(rows:Group[]) {
    return rows.filter(g=>g.currency || (g.converted && canConvert)).map(g=>({
      currency:g.converted ? base! : g.currency,converted:g.converted,amount:g.amount,
      checked:g.checked,lines:g.lines,above:g.above,below:g.below,delta:g.delta,
      fulfilled:g.fulfilled,outstanding:g.outstanding,review:g.review
    }));
  }
  const byDept = new Map<string,Group[]>();
  for (const row of groups) {
    if (row.department===null) continue;
    if (!byDept.has(row.department)) byDept.set(row.department,[]);
    byDept.get(row.department)!.push(row);
  }
  const departments = Array.from(byDept,([code,rows])=>({code,values:values(rows),
    quantities:rows.filter(g=>g.unit).map(g=>({unit:g.unit,ordered:g.ordered}))}));
  const lines = totals.reduce((n,r)=>n+r.lines,0);
  const orders = totals.reduce((n,r)=>n+r.orders,0);
  const pages = Math.max(1,Math.ceil(lines/20));
  const page = Math.max(1,Math.min(pages,Number.isSafeInteger(input?.page) ? input!.page! : 1));
  // Keep the original movements grouped by unit for the expanded line.
  const convertedAmount = !canConvert ? tx`null::numeric` : erp ? exported : tx`
    case when o.currency=${base} then l.net_amount else l.net_amount/(
      select rate from (${rates}) fx where fx.period_start=date_trunc('year',o.ordered_on)::date
        and fx.quote_currency=o.currency) end`;
  const rows = await tx<Line[]>`
    select a.*,case when a.simulated is null then coalesce((select json_agg(r order by r.unit) from (
      select sum(g.quantity)::text qty,g.unit from peran.goods_receipts g
      where g.organization_id=${org} and g.line_id=a.id and g.source_key=a.source group by g.unit
    ) r),case when a.snapshot_qty is not null then json_build_array(json_build_object('qty',a.snapshot_qty,'unit',a.unit)) else '[]'::json end)
      when a.simulated::numeric=0 then '[]'::json
      else json_build_array(json_build_object('qty',a.simulated,'unit',a.unit)) end as receipts from (
      select receipt.state,sim.simulated::text,to_char(coalesce(sim.due,pos.due,(l.erp_fields->>'due')::date),'YYYY-MM-DD') as due,
        pos.remaining::text as "erpOpen",to_char(pos.observed_at,'YYYY-MM-DD') as "erpDate",
        flags.late,basis.ref::text as reference,flags.variance::text,check_price.reason,
        case when sim.reference is null then term.version end revision,
        round(ppv.impact,2)::text impact,round(100*flags.variance/nullif(basis.ref,0),2)::text percent,
        case when receipt.state<>'review' then greatest(l.quantity-net.received,0)::text end remaining,
        case when receipt.state<>'review' then greatest(net.received-l.quantity,0)::text end excess,
        coalesce(l.department_code,'') department,l.id,o.source_key as source,o.order_number as number,l.line_no as line,
        to_char(o.ordered_on,'YYYY-MM-DD') as date,s.code as vendor,s.name as supplier,
        l.erp_fields->>'receivedQty' snapshot_qty,l.erp_fields->>'deliveredOn' "deliveredOn",
        l.erp_fields->>'projectNo' "projectNo",l.erp_fields->>'acceptedOn' "acceptedOn",l.erp_fields->>'statisticalOn' "statisticalOn",
        p.code as site,l.erp_fields->>'infoRecord' as "infoRecord",l.source_item as raw,l.description,i.code,i.name,i.archived,
        round(${convertedAmount},2)::text as "convertedAmount",
        l.quantity::text qty,l.order_unit as unit,l.net_amount::text amount,o.currency,
        l.net_price::text price,l.price_unit as per,l.price_uom as uom
      ${where} order by o.ordered_on desc,o.source_key,o.order_number,l.line_no
      limit 20 offset ${(page-1)*20}
    ) a order by a.date desc,a.source,a.number,a.line`;
  const filter:OrderFilter = {valuation,query,year,currency,status,page,order,delivery,scenario,alert,priceCheck,department:order ? undefined : department};
  return {filter,base,erp,canConvert,values:values(overall),departments,totals,quantities,lines,orders,pages,rows,years:[...new Set(options.map(o=>o.year))],
    currencies:[...new Set(options.map(o=>o.currency))].sort()};
}
