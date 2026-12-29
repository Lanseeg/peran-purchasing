import type {TransactionSql} from "postgres";
import {spendRules} from "./spend-rules.ts";

export type Footprint={location:string|null;revision:number|null;leaf:string;site:string|null;source:string;lines:number;kind:"item"|"supplier"|"document"|"branch";code:string;name:string;id:string};
export async function footprint(tx:TransactionSql,org:string,year?:number,plant?:string){
  if(year!=null&&(!Number.isInteger(year)||year<1900||year>2200)||plant&& !/^[a-f0-9-]{36}$/.test(plant))throw Error("TECH_INVALID");
  return tx<Footprint[]>`with base as (
    select coalesce(i.subcategory_id,cr.subcategory_id,ar.subcategory_id) leaf,l.site_id site,l.source_key source,l.item_id,o.supplier_id
    from peran.purchase_order_lines l join peran.purchase_orders o on o.organization_id=l.organization_id and o.id=l.order_id
    left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    ${spendRules(tx)}
    where l.organization_id=${org} and not l.is_deleted
    ${plant?tx`and l.site_id=${plant}`:tx``}
    ${year?tx`and o.ordered_on>=make_date(${year},1,1) and o.ordered_on<make_date(${year+1},1,1)`:tx``}
  ), refs as (
    select leaf,site,source,'branch' kind,leaf id,count(*)::int lines from base group by 1,2,3
    union all select distinct leaf,site,source,'supplier',supplier_id,0 from base
    union all select distinct leaf,site,source,'item',item_id,0 from base where item_id is not null
    union all select distinct b.leaf,b.site,b.source,'document',d.document_id,0 from base b
      join peran.item_documents d on d.organization_id=${org} and d.item_id=b.item_id
    union all select subcategory_id,null::uuid,'','item',id,0 from peran.items where organization_id=${org} and not archived
  )
  select r.*,p.code as location,case when not i.archived then i.revision end revision,coalesce(i.code,s.code,d.code,'') code,coalesce(i.name,s.name,d.title,'') name from refs r
    left join peran.sites p on p.organization_id=${org} and p.id=r.site
    left join peran.items i on r.kind='item' and i.organization_id=${org} and i.id=r.id
    left join peran.suppliers s on r.kind='supplier' and s.organization_id=${org} and s.id=r.id
    left join peran.technical_documents d on r.kind='document' and d.organization_id=${org} and d.id=r.id
    where r.leaf is not null and (r.kind<>'document' or not d.archived) order by code`;
}
