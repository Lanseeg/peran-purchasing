import {branchScope} from "./branch-scope.ts";
import {spendRules,classificationId} from "./spend-rules.ts";
import type { TransactionSql } from "postgres";

export type Focus = {kind:"item"|"supplier";code:string};
export type Drill={search?:string;sort?:string;desc?:boolean;field:string;page:number;iso:string;value?:string;source?:string};
export type Slice = {regroup?:"supplier"|"item"|"plants";year?:number;timeline?:boolean;timelineBy?:"total"|"family"|"category"|"plants";scopeCategory?:string;family?:string;withoutItem?:boolean;summaryOnly?:boolean;treeSummary?:boolean;treeSource?:string;drill?:Drill;basis?:"erp"|"native"|"budget";quantity?:boolean;plant?:string;treeParent?:string;rank?:"family"|"plants"|"supplier"|"item"|"category";category?:string;sub?:string;focus?:Focus};
type Row = {external_code?:string|null;unlinked?:number;gaps?:string|null;sites:number;vendors:number;items:number;families:number;id:string;name:string;code:string;currency:string;amount:string;orders:number;lines:number;erp:boolean;fallback:boolean};
type Scope = {organization:string}|{demo:true};
export type Report = Awaited<ReturnType<typeof purchasing>>;

export function checkFocus(value?:Focus) {
  if (value!==undefined && (!value || !["item","supplier"].includes(value.kind) ||
    typeof value.code!=="string" || !value.code || value.code.length>200)) throw Error("INVALID_ORDER");
  return value;
}

// A purchase line contributes exactly once. Never join receipts or the multi-source catalogue here.
export async function purchasing(tx:TransactionSql,scope:Scope,slice:Slice={},target="EUR") {
  const demo = "demo" in scope;
  const org = demo ? "dd08d32b-78fb-4666-a68d-5b63a633c701" : scope.organization;
  if (!["EUR","USD","GBP","CNY","JPY","CHF"].includes(target)) target="EUR";
  const {family,category,sub,year} = slice;
  if(year!==undefined && (!Number.isInteger(year)||year<1000||year>9999))throw Error("INVALID_ORDER");
  if(slice.treeSource!==undefined&&(typeof slice.treeSource!=="string"||slice.treeSource.length>80))throw Error("INVALID_ORDER");
  const quantity=slice.quantity===true;
  const erp=!quantity && slice.basis==="erp";
  const native=!quantity && slice.basis==="native";
  if(erp)target="EUR";
  const focus = checkFocus(slice.focus);
  for (const id of [family,category,sub,slice.treeParent,slice.scopeCategory,slice.plant]) if (id!==undefined && (typeof id!=="string" || !id || id.length>40))
    throw Error("INVALID_ORDER");
  const tree=slice.treeParent;
  const kind = slice.regroup==="plants"||slice.regroup==="supplier"||slice.regroup==="item"?slice.regroup:
    focus?.kind==="item" ? "supplier" : focus || sub ? "item" : tree ? (slice.rank==="category"?"category":"sub") : category ? "sub" :
    slice.rank==="family"||slice.rank==="plants"||slice.rank==="supplier"||slice.rank==="item"?slice.rank:"category";
  const node = kind==="plants"?tx`p.id,p.name,p.code`:kind==="supplier" ? tx`s.id,s.name,s.code` : kind==="item" ? tx`i.id,i.name,i.code` :
    kind==="family"?tx`f.id,f.name,''::text as code` :
    tree ? tx`branch.id,branch.name,''::text as code` :
    kind==="sub" ? tx`b.id,b.name,''::text as code` :
    tx`coalesce(c.id,f.id) id,coalesce(c.name,f.name) name,f.name as code`;
  // Just after a bulk load, row estimates can still describe an empty catalogue.
  // Keep the planner preference local to this reporting transaction.
  if (!demo) await tx`set local enable_nestloop = off`;
  const drill=slice.drill;
  const field=drill?.field??"materialGroup";
  if(!["materialGroup","buyerGroup","costCenter","docType","company","purchOrg","account","storage","vendor","item","description"].includes(field) ||
    drill && (!Number.isSafeInteger(drill.page)||drill.page<0||drill.page>1000000||typeof drill.iso!=="string"||
      [drill.value,drill.source].some(x=>x!==undefined&&typeof x!=="string")))throw Error("INVALID_ORDER");
  if(drill?.search!==undefined&&(typeof drill.search!=="string"||drill.search.length>160))throw Error("INVALID_ORDER");
  const sort=drill?.sort==="amount"?tx`cost`:drill?.sort==="vendor"?tx`lower(vendor)`:
    drill?.sort==="description"?tx`lower(description)`:tx`order_number`;
  const dim=field==="vendor"?tx`s.code||' · '||s.name`:field==="item"?tx`i.code||' · '||i.name`:
    field==="description"?tx`l.description`:tx`l.erp_fields->>${field}::text`;
  const timelineBy=slice.timelineBy??"category";
  const siteSeries=slice.timeline===true&&timelineBy==="plants";
  const dimension=siteSeries?tx`site_code`:timelineBy==="family"?tx`family_id`:tx`spend_category`;
  const cte=tx`
    with base as (
      select ${node},l.site_id,${kind==="item"?tx`l.source_item as external_ref,`:tx``}${siteSeries?tx`p.code site_code,`:tx``}s.id vendor_id,i.id material_id,f.id family_id,coalesce(c.id,f.id) spend_category,
        ${drill?tx`${dim} dimension,l.source_key src,s.code vendor_code,s.archived vendor_archived,l.id line_id,l.line_no,o.order_number,s.name vendor,
          l.description,b.id as current_branch,l.erp_fields->>'materialGroup' as mg,i.code material,l.source_item,l.erp_fields->>'groupName' group_name,`:tx`` }
        ${erp?tx`case when o.currency='EUR' then l.net_amount else (l.erp_fields->>'eur')::numeric end`:tx`null::numeric`} as export_amount,
        o.id as po,o.ordered_on,o.currency,l.order_unit,l.net_amount as amount,l.quantity,date_trunc('year',o.ordered_on::timestamp)::date as yr
      from peran.purchase_orders o
      join peran.purchase_order_lines l on l.organization_id=o.organization_id and l.order_id=o.id
      ${kind==="plants"||siteSeries?tx`join peran.sites p on p.organization_id=l.organization_id and p.id=l.site_id`:tx``}
      join peran.suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
      left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
      ${spendRules(tx)}
      left join peran.classification_targets b on b.organization_id=l.organization_id and b.id=${classificationId(tx)}
      ${tree?tx`join (${branchScope(tx,org,tree)}) scope on scope.id=b.id
        join peran.classification_targets branch on branch.organization_id=b.organization_id and branch.id=scope.bucket`:tx``}
      left join peran.categories c on c.organization_id=b.organization_id and c.id=b.category_id
      left join peran.families f on f.organization_id=b.organization_id and f.id=b.family_id
      where o.organization_id=${org} and not l.is_deleted
      ${demo ? tx`and o.source_key='DEMO:100' and exists (select from peran.organizations
        where id=${org} and name='Hermin Co. · Démo Peran')` : tx``}
      ${year ? tx`and o.ordered_on >= make_date(${year},1,1) and o.ordered_on < make_date(${year+1},1,1)` : tx``}
      ${slice.treeSummary===true?tx`and not b.archived`:tx``}
      ${slice.treeSource?tx`and l.source_key=${slice.treeSource}`:tx``}
      ${slice.scopeCategory ? tx`and coalesce(c.id,f.id)::text=${slice.scopeCategory}` : tx``}
      ${slice.plant?tx`and l.site_id::text=${slice.plant}`:tx``}
      ${family ? tx`and f.id::text=${family}` : tx``}
      ${category ? tx`and coalesce(coalesce(c.id,f.id)::text,'none')=${category}` : tx``}
      ${sub && sub!=="none" && slice.treeSummary?tx`and b.id in (with recursive tree as (
        select id from peran.subcategories where organization_id=${org} and id::text=${sub}
        union all select s.id from peran.subcategories s join tree t on s.parent_sub_id=t.id where s.organization_id=${org}
      ) select id from tree)`:sub?tx`and coalesce(b.id::text,'none')=${sub}`:tx``}
      ${focus?.kind==="item" ? tx`and i.code=${focus.code}` : focus ? tx`and s.code=${focus.code}` : tx``}
    ), rates as (
      select distinct on (period_start,quote_currency) period_start,quote_currency,units_per_base as rate
      from peran.fx_rates where organization_id=${org} and kind='budget' and base_currency='EUR'
      order by period_start,quote_currency,recorded_at desc
    ), valued as (
      select a.*,case when export_amount is not null then export_amount when currency=${target} then amount
        else amount / (case when currency='EUR' then 1 else r.rate end)
          * (case when ${target}::text='EUR' then 1 else d.rate end) end as converted,
        case when currency<>'EUR' and r.rate is null then currency else ${target}::text end as missing_iso
      from base a left join rates r on r.period_start=a.yr and r.quote_currency=a.currency
      left join rates d on d.period_start=a.yr and d.quote_currency=${target}
    ), measured as (
      select *, ${erp} and bool_and(export_amount is not null) over () as erp,
        ${native} or bool_or(converted is null) over () as missing from valued
    ), priced as (
      select *,not ${quantity} and not erp and missing as fallback,
        case when ${quantity} then order_unit when erp then 'EUR' when missing then currency else ${target} end as iso,
        case when ${quantity} then quantity when erp then export_amount when missing then amount else converted end as cost from measured
      where true ${slice.withoutItem===true?tx`and material_id is null`:tx``}
      ${drill?.search?tx`and strpos(lower(concat_ws(' ',order_number,line_no,vendor,vendor_code,description,material,src,mg,group_name)),lower(${drill.search}::text))>0`:tx``}
    )`;
  const rows=await tx<Row[]>`${cte}
    select count(*) filter(where material_id is null)::int as unlinked,
      ${kind==="item"?tx`case when min(external_ref)=max(external_ref) then min(external_ref) end as external_code,`:tx``}
      count(distinct site_id)::int sites,count(distinct vendor_id)::int vendors,count(distinct material_id)::int items,count(distinct spend_category)::int families,
      ${slice.summaryOnly===true?tx`'total'::text as id,''::text as name,''::text as code`:tx`
      case when grouping(id)=1 then 'total' else coalesce(id::text,'none') end as id,
      coalesce(name,'') as name,coalesce(code,'') as code`},iso as currency,
      round(sum(cost),6)::text as amount,count(distinct po)::int as orders,count(*)::int as lines,fallback,erp,
      string_agg(distinct missing_iso||' · '||extract(year from yr)::int, ', ')
        filter(where converted is null and fallback and not ${native}) as gaps
    from priced group by grouping sets ((iso,fallback,erp)${slice.summaryOnly===true?tx``:tx`,(iso,fallback,erp,id,name,code)`})
    order by iso,sum(cost) desc,name`;
  // Match the exact currency fallback, returns and filters used by the supplier breakdown.
  const description=drill?.field==="description" && drill.value!==undefined ? {value:drill.value,iso:drill.iso} : undefined;
  // Filter after valuation to preserve the currency basis of the parent total.
  const selectedText=description?tx`where iso=${description.iso} and coalesce(dimension,'')=${description.value}`:tx``;
  const suppliers=description?await tx<{code:string;name:string;archived:boolean;amount:string;orders:number}[]>`${cte}
    select vendor_code as code,vendor as name,vendor_archived as archived,
      round(sum(cost),6)::text amount,count(distinct po)::int orders
    from priced ${selectedText}
    group by vendor_id,vendor_code,vendor,vendor_archived order by sum(cost) desc,vendor_code`:[];
  // Keep distinct order counts at portfolio level, even for multi-category orders.
  const breakdown=slice.timeline===true&&!focus&&!drill&&timelineBy!=="total";
  const monthly=(description||(focus?.kind==="item"||slice.timeline===true)&&!drill)&&!quantity?await tx<{
    category?:string|null;month:string;currency:string;amount:string;orders:number;lines:number
  }[]>`${cte}
    select to_char(ordered_on,'YYYY-MM') as month,iso as currency,round(sum(cost),6)::text as amount,
      count(distinct po)::int as orders,count(*)::int as lines
      ${breakdown?tx`,case when grouping(${dimension})=0 then coalesce(${dimension}::text,'none') end as category`:tx``}
    from priced ${selectedText}
    ${breakdown?tx`group by grouping sets ((1,2),(1,2,${dimension}))`:tx`group by 1,2`}
    order by 1,2`:[];
  const history=monthly.filter(r=>!r.category).map(({month,currency,amount,orders,lines})=>({month,currency,amount,orders,lines}));
  const categoryHistory=monthly.flatMap(r=>r.category?[{category:r.category,month:r.month,currency:r.currency,amount:r.amount}]:[]);
  // Observed orders complement explicit catalogue links without approving a source.
  const linked = focus && !demo && !slice.summaryOnly ? await tx<{code:string;name:string;archived:boolean}[]>`
    select distinct ${focus.kind==="item" ? tx`s.code,s.name,s.archived` : tx`i.code,i.name,i.archived`}
    from (
      select organization_id,item_id,supplier_id from peran.supplier_items where organization_id=${org}
      union all
      select o.organization_id,x.item_id,o.supplier_id from peran.purchase_orders o
      join peran.purchase_order_lines x on x.organization_id=o.organization_id and x.order_id=o.id
      where o.organization_id=${org} and not x.is_deleted and x.item_id is not null
    ) l join peran.items i on i.id=l.item_id and i.organization_id=l.organization_id
    join peran.suppliers s on s.id=l.supplier_id and s.organization_id=l.organization_id
    where l.organization_id=${org} and ${focus.kind==="item" ? tx`i.code=${focus.code}` : tx`s.code=${focus.code}`}
    order by code` : [];
  const groups=drill?await tx<{value:string;source:string;label:string;lines:number;withoutItem:number;amount:string}[]>`${cte}
    select coalesce(dimension,'') as value,case when ${field==="materialGroup"} then src else '' end as source,
      case when ${field==="materialGroup"} then max(group_name) else '' end as label,
      count(*)::int lines,count(*) filter(where material_id is null)::int as "withoutItem",
      round(sum(cost),6)::text amount from priced where iso=${drill.iso}
    group by 1,2 order by sum(cost) desc,1,2`:[];
  const details=drill?await tx<{line_id:string;current_branch:string|null;src:string;mg:string|null;order_number:string;line_no:number;description:string;vendor:string;
    material:string|null;source_item:string|null;amount:string}[]>`${cte}
    select line_id,current_branch,src,mg,order_number,line_no,description,vendor,material,source_item,round(cost,6)::text amount
    from priced where iso=${drill.iso}
      ${drill.value===undefined?tx``:tx`and coalesce(dimension,'')=${drill.value}`}
      ${drill.source?tx`and src=${drill.source}`:tx``}
    order by ${sort} ${drill.desc===true?tx`desc`:tx`asc`} nulls last,order_number,line_no,line_id limit 25 offset ${drill.page*25}`:[];
  const locations=kind==="plants"?await tx<{id:string;latitude:number;longitude:number}[]>`
    select id,latitude,longitude from peran.sites where organization_id=${org} and latitude is not null and longitude is not null`:[];
  return {locations,history,timelineBy,categoryHistory,suppliers,groups,details,kind,linked,totals:rows.filter(r=>r.id==="total"),rows:rows.filter(r=>r.id!=="total")};
}
