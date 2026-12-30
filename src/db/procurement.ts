import type {TransactionSql} from "postgres";

type Filter={year?:number;plant?:string;supplier?:string;buyer?:string;planner?:string;band?:number;page?:number};
type Choice={id:string;name:string};
type Stats={site:string|null;code:string;name:string;latitude:number|null;longitude:number|null;amount:number|null;
  balance:number|null;lines:number;unknown:number;orders:number;late:number;complete:number;ontime:number;
  depth:number|null;worst:number|null;bands:number[];undated:number};
type Line={id:string;source:string;site:string;supplier:string;vendor:string;po:string;line:number;
  label:string;item:string;unit:string;qty:number;remaining:number;due:string;accepted:string;statistical:string;
  days:number|null;currency:string;value:number;buyer:string;planner:string};
type Report={today:string;suppliers:Choice[]|null;buyers:string[]|null;planners:string[]|null;stats:Stats[];months:{month:string;rate:number}[]|null;
  rows:Line[]|null;matches:number};

export async function procurement(tx:TransactionSql,org:string,filter:Filter={}){
  if(!filter||typeof filter!=="object"||Array.isArray(filter))throw Error("INVALID_ORDER");
  const {year,plant,supplier,buyer,planner,band,page=0}=filter;
  if(year!=null&&(!Number.isInteger(year)||year<1000||year>9999)||
    !Number.isInteger(page)||page<0||page>1000000||band!=null&&(!Number.isInteger(band)||band<0||band>6)||
    [plant,supplier,buyer,planner].some(v=>v!=null&&(typeof v!=="string"||v.length>512)))throw Error("INVALID_ORDER");
  const [result]=await tx<{book:Report}[]>`
    with rates as (
      select distinct on (period_start,quote_currency) period_start,quote_currency,units_per_base rate
      from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency='EUR'
      order by period_start,quote_currency,recorded_at desc,id desc
    ), base as (
      select l.id,l.source_key source,l.site_id::text site,p.code,p.name,p.latitude,p.longitude,
        s.id::text supplier,s.name vendor,s.code vendor_code,o.id oid,o.order_number po,l.line_no line,
        l.source_item item,l.description label,l.quantity qty,l.order_unit unit,l.net_amount net,o.currency,
        case when o.currency='EUR' then l.net_amount else coalesce((l.erp_fields->>'eur')::numeric,l.net_amount/r.rate) end eur,
        l.erp_fields f,l.erp_fields->>'buyerGroup' buyer,l.erp_fields->>'planner' planner,
        (l.erp_fields->>'acceptedOn')::date accepted,(l.erp_fields->>'statisticalOn')::date statistical,
        coalesce(pos.due,(l.erp_fields->>'due')::date) due,coalesce(pos.remaining,(l.erp_fields->>'open')::numeric) explicit_open
      from peran.purchase_order_lines l join peran.purchase_orders o on o.organization_id=l.organization_id and o.id=l.order_id
      join peran.sites p on p.organization_id=l.organization_id and p.id=l.site_id
      join peran.suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
      left join peran.open_positions pos on pos.organization_id=l.organization_id and pos.line_id=l.id
      left join rates r on r.period_start=date_trunc('year',o.ordered_on)::date and r.quote_currency=o.currency
      where l.organization_id=${org} and not l.is_deleted
        ${plant?tx`and l.site_id::text=${plant}`:tx``}
        ${year?tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`:tx``}
    ), selected as (
      select *,coalesce(statistical,accepted,due) reference_date,coalesce(accepted,due) expected,
        qty>0 and net>=0 and coalesce(f->>'returned','')<>'X' eligible
      from base where true
        ${supplier?tx`and supplier=${supplier}`:tx``}
        ${buyer?tx`and buyer=${buyer}`:tx``}
        ${planner?tx`and planner=${planner}`:tx``}
    ), receipts as (
      select b.id,sum(g.quantity) received,coalesce(sum(g.quantity) filter(where g.posted_on<=b.reference_date),0) timely,
        bool_or(g.unit<>b.unit) mismatch
      from selected b join peran.goods_receipts g on g.organization_id=${org} and g.line_id=b.id group by b.id
    ), measured as (
      select b.*,coalesce(r.received,(f->>'receivedQty')::numeric) received,r.mismatch,
        coalesce(r.timely,case when f->>'deliveredOn' is not null then
          case when (f->>'deliveredOn')::date<=reference_date then (f->>'receivedQty')::numeric else 0 end end) timely
      from selected b left join receipts r on r.id=b.id
    ), valued as (
      select *,case when eligible and mismatch is not true and coalesce(received,0)>=0
        then coalesce(explicit_open,case when f->>'complete'='X' then 0 else case when received is not null then greatest(qty-received,0) end end) end remaining,
        eligible and mismatch is not true and reference_date is not null and timely is not null and received>=qty
          and coalesce(explicit_open,0)=0 delivered,
        current_date-expected days
      from measured
    ), classified as (
      select *,case when days is null then 6 when days<=0 then 0 when days<=5 then 1
        when days<=10 then 2 when days<=20 then 3 when days<=30 then 4 else 5 end bucket
      from valued
    ), stats as (
      select site,max(code) code,max(name) name,max(latitude) latitude,max(longitude) longitude,
        case when bool_and(eur is not null) then sum(eur) end amount,
        case when count(*) filter(where remaining>0 and eur is null)=0
          then coalesce(sum(eur*remaining/nullif(qty,0)) filter(where remaining>0),0) end balance,
        count(*) filter(where remaining>0) lines,count(distinct oid) filter(where remaining>0) orders,
        count(*) filter(where eligible and remaining is null) unknown,
        count(*) filter(where remaining>0 and days>0) late,count(*) filter(where remaining>0 and days is null) undated,
        count(*) filter(where delivered) complete,count(*) filter(where delivered and timely>=qty) ontime,
        round(avg(days) filter(where remaining>0 and days>0),1) depth,max(days) filter(where remaining>0 and days>0) worst,
        array[count(*) filter(where remaining>0 and bucket=1),count(*) filter(where remaining>0 and bucket=2),
          count(*) filter(where remaining>0 and bucket=3),count(*) filter(where remaining>0 and bucket=4),
          count(*) filter(where remaining>0 and bucket=5)] bands
      from classified group by grouping sets ((),(site))
    ), pending as (
      select id,source,code site,supplier,vendor,po,line,item,label,unit,qty,remaining,due,accepted,statistical,days,currency,
        round(net*remaining/nullif(qty,0),2) value,buyer,planner
      from classified where remaining>0 ${band!=null?tx`and bucket=${band}`:tx``}
    ), months as (
      select to_char(reference_date,'YYYY-MM') as month,round(100.0*count(*) filter(where timely>=qty)/count(*),1) rate
      from classified where delivered group by 1
    )
    select json_build_object('today',current_date,
      'suppliers',(select json_agg(v order by name) from (select distinct supplier id,vendor_code||' · '||vendor name from base) v),
      'buyers',(select json_agg(distinct buyer order by buyer) from base where buyer is not null),
      'planners',(select json_agg(distinct planner order by planner) from base where planner is not null),
      'stats',(select json_agg(s order by site nulls first) from stats s),
      'months',(select json_agg(m order by month) from months m),
      'matches',(select count(*) from pending),
      'rows',(select json_agg(t) from (select * from pending order by days desc nulls last,vendor,po,line,id limit 40 offset ${page*40}) t)
    ) book`;
  return result.book;
}
