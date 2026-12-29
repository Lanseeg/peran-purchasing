import type {TransactionSql} from "postgres";
import {identifier,invalid} from "./technical-fields.ts";

export async function itemSpecs(tx:TransactionSql,org:string,item:unknown,change?:Record<string,unknown>){
  const id=identifier(item);
  if(change!==undefined){
    const doc=identifier(change?.document);
    if(change.operation==="link"){
      const result=await tx`insert into peran.item_documents (organization_id,item_id,document_id)
        select i.organization_id,i.id,d.id from peran.items i join peran.technical_documents d
        on d.organization_id=i.organization_id where i.organization_id=${org} and i.id=${id}
        and d.id=${doc} and not i.archived and not d.archived on conflict do nothing returning item_id`;
      if(!result.length)throw Error("TECH_CONFLICT");
    }else if(change.operation==="unlink"){
      await tx`delete from peran.item_documents x where x.organization_id=${org}
        and item_id=${id} and document_id=${doc} and exists(select from peran.items i
          where i.organization_id=${org} and i.id=${id} and not archived)`;
    }else invalid();
  }
  return tx<{id:string;issuer:string;edition:string;code:string;title:string;link:string;scope:string;archived:boolean;linked:boolean}[]>`
    select d.id,d.issuer,d.edition,d.code,d.title,d.link,d.scope,d.archived,x.item_id is not null linked
    from peran.technical_documents d left join peran.item_documents x on x.organization_id=d.organization_id
      and x.document_id=d.id and x.item_id=${id}
    where d.organization_id=${org} and (not d.archived or x.item_id is not null)
    order by d.archived,d.issuer,d.code`;
}

export async function priceHistory(tx:TransactionSql,org:string,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))throw Error("INVALID_ORDER");
  return tx<{month:string;currency:string;vendor:string;archived:boolean;code:string;name:string;site:string;unit:string;qty:number;price:number;baseline:number|null;impact:number|null}[]>`
    with monthly as (
      select date_trunc('month',o.ordered_on) m,o.currency,o.supplier_id,l.item_id,l.site_id,l.order_unit,
        sum(l.quantity) qty,sum(l.net_amount)/sum(l.quantity) price
      from peran.purchase_orders o join peran.purchase_order_lines l on l.order_id=o.id and l.organization_id=o.organization_id
      where o.organization_id=${org} and not l.is_deleted
        ${plant?tx`and l.site_id::text=${plant}`:tx``} and l.item_id is not null
        and l.quantity>0 and l.net_amount>0 and coalesce(l.erp_fields->>'returned','')<>'X'
      group by 1,2,3,4,5,6
    ), priced as (
      select *,lag(price) over(partition by currency,supplier_id,item_id,site_id,order_unit order by m) baseline from monthly
    )
    select to_char(m,'YYYY-MM') as month,currency,s.code vendor,i.code,i.archived,i.name,p.code site,order_unit unit,
      qty::float8,price::float8,baseline::float8,((price-baseline)*qty)::float8 impact
    from priced join peran.suppliers s on s.id=supplier_id and s.organization_id=${org}
    join peran.items i on i.id=item_id and i.organization_id=${org}
    join peran.sites p on p.id=site_id and p.organization_id=${org} order by m,i.code,s.code`;
}

export async function supplierMetrics(tx:TransactionSql,org:string,code?:string,year?:number,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))invalid();
  if(year!==undefined&&(!Number.isInteger(year)||year<1000||year>9999))invalid();
  if(code!==undefined&&typeof code!=="string")invalid();
  const base=tx`from peran.purchase_orders o join peran.purchase_order_lines l
    on l.organization_id=o.organization_id and l.order_id=o.id
    join peran.suppliers s on s.id=o.supplier_id and s.organization_id=o.organization_id
    where o.organization_id=${org} and not l.is_deleted
    ${plant?tx`and l.site_id::text=${plant}`:tx``}
    ${year?tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`:tx``}
    ${code===undefined?tx``:tx`and s.code=${code}`}`;
  const spend=tx`case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end`;
  const ranking=code===undefined?await tx<{code:string;name:string;archived:boolean;value:number|null}[]>`
    select s.code,s.name,s.archived,case when count(${spend})=count(*) then sum(${spend})::float8 end as value
    ${base} group by s.id order by value desc nulls last,s.code`:[];
  const months=await tx<{month:string;orders:number;value:number|null}[]>`
    select to_char(o.ordered_on,'YYYY-MM') as month,count(distinct o.id)::int as orders,
      case when count(${spend})=count(*) then sum(${spend})::float8 end as value ${base} group by 1 order by 1`;
  const [delivery]=await tx<{open:number;late:number;complete:number;ontime:number}[]>`
    with lines as (
      select l.id,l.quantity,l.order_unit,l.erp_fields f ${base}
        and l.quantity>0 and l.net_amount>=0 and coalesce(l.erp_fields->>'returned','')<>'X'
    ), dated as (
      select x.*,coalesce((f->>'statisticalOn')::date,(f->>'acceptedOn')::date,p.due,(f->>'due')::date) due,coalesce(p.remaining,(f->>'open')::numeric) remaining
      from lines x left join peran.open_positions p on p.organization_id=${org} and p.line_id=x.id
    ), receipts as (
      select x.id,x.due,x.quantity,x.remaining,
        case when count(g.line_id)>0 then sum(g.quantity) else (x.f->>'receivedQty')::numeric end received,
        case when count(g.line_id)>0 then coalesce(sum(g.quantity) filter(where g.posted_on<=x.due),0)
          when x.f->>'deliveredOn' is not null then
            case when (x.f->>'deliveredOn')::date<=x.due then (x.f->>'receivedQty')::numeric else 0 end
        end by_due,
        bool_or(g.unit<>x.order_unit) mismatch from dated x
      left join peran.goods_receipts g on g.organization_id=${org} and g.line_id=x.id
      where x.due is not null group by x.id,x.due,x.quantity,x.remaining,x.f
    ), measured as (
      select *,coalesce(remaining,quantity-received)>0 outstanding,
        by_due is not null and received>=quantity and coalesce(remaining,0)=0 delivered from receipts where mismatch is not true
    )
    select count(*) filter(where outstanding)::int as open,
      count(*) filter(where outstanding and due<current_date)::int late,
      count(*) filter(where delivered)::int complete,
      count(*) filter(where delivered and by_due>=quantity)::int ontime from measured`;
  const erp=code===undefined?[]:await tx<Record<string,string|null>[]>`
    select distinct on (p.code,o.source_key) p.code site,o.source_key,
      l.erp_fields->>'siren' siren,l.erp_fields->>'siret' siret,l.erp_fields->>'vat' vat,
      l.erp_fields->>'street' street,l.erp_fields->>'postcode' postcode,l.erp_fields->>'city' city,
      l.erp_fields->>'country' country,l.erp_fields->>'terms' terms,l.erp_fields->>'incoterm' incoterm,
      o.ordered_on::text observed
    from peran.purchase_orders o join peran.purchase_order_lines l on l.order_id=o.id and l.organization_id=o.organization_id
    join peran.sites p on p.id=l.site_id and p.organization_id=l.organization_id
    join peran.suppliers s on s.id=o.supplier_id and s.organization_id=o.organization_id
    where o.organization_id=${org} and s.code=${code} and not l.is_deleted
    ${plant?tx`and p.id::text=${plant}`:tx``}
    order by p.code,o.source_key,o.ordered_on desc,l.id`;
  const master=code===undefined?[]:await tx<Record<string,string|null>[]>`
    select p.code site,e.source_key,e.external_code,e.siren,e.siret,e.vat,e.street,e.postcode,e.city,e.country,
      e.phone,e.email,e.industry,e.terms,e.incoterm,e.observed_at::date::text observed
    from peran.supplier_erp e join peran.suppliers s on s.id=e.supplier_id and s.organization_id=e.organization_id
    join peran.sites p on p.id=e.site_id and p.organization_id=e.organization_id
    where e.organization_id=${org} and s.code=${code} ${plant?tx`and p.id::text=${plant}`:tx``} order by e.observed_at desc`;
  return {ranking,months,delivery,erp,master};
}

export async function itemInfoRecords(tx:TransactionSql,org:string,item:unknown,plant?:string){
  if(plant!==undefined&&(typeof plant!=="string"||!plant||plant.length>40))invalid();
  const id=identifier(item);
  return tx<{reference:string;source:string;site:string;vendor:string;name:string}[]>`
    select distinct l.erp_fields->>'infoRecord' as reference,l.source_key as source,
      p.code as site,s.code as vendor,s.name
    from peran.purchase_order_lines l
    join peran.purchase_orders o on o.organization_id=l.organization_id and o.id=l.order_id
    join peran.suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
    join peran.sites p on p.organization_id=l.organization_id and p.id=l.site_id
    where l.organization_id=${org} and l.item_id=${id} and not l.is_deleted
      ${plant?tx`and l.site_id::text=${plant}`:tx``}
      and nullif(l.erp_fields->>'infoRecord','') is not null
    order by vendor,site,source,reference`;
}
