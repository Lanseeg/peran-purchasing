import type { TransactionSql } from "postgres";

type Candidate = {code:string;name:string;remembered:boolean};
export type MatchPreview = {
  candidates:Candidate[];snapshot:string;supplier:string;site:string;text:string|null;
  linked:string|null;writable:boolean;
};
type Request = {line:string;lookup?:string;code?:string;remember?:boolean;preview?:MatchPreview};
const demoId = "dd08d32b-78fb-4666-a68d-5b63a633c701";

// Generate proposals from the ERP label alone, never from the current internal link.
export async function itemMatch(tx:TransactionSql,scope:{organization:string;role:string}|{demo:true},input:Request) {
  const demo = "demo" in scope;
  const org = demo ? demoId : scope.organization;
  if (typeof input.line!=="string") throw Error("INVALID_ENTRY");
  const writable = !demo && org!==demoId && ["admin","buyer"].includes(scope.role);
  if (input.code!==undefined) {
    if (!writable) throw Error("DENIED");
    const p = input.preview;
    if (!p || typeof input.code!=="string" || !input.code.trim() ||
        typeof input.remember!=="boolean" || typeof p.snapshot!=="string" ||
        typeof p.supplier!=="string" || typeof p.site!=="string" ||
        !(p.text===null || typeof p.text==="string")) throw Error("INVALID_ENTRY");
    await tx`select peran.confirm_item_match(${org},${input.line},${p.snapshot},
      ${p.supplier},${p.site},${p.text},${input.code.trim()},${input.remember})`;
    return {saved:true};
  }
  const [line] = await tx`select l.source_as_of::text snapshot,l.source_key,l.site_id site,
    o.supplier_id supplier,l.description as text,i.code linked,
    btrim(upper(regexp_replace(coalesce(l.description,''),'[[:space:]]+',' ','g'))) label
    from peran.purchase_order_lines l join peran.purchase_orders o
      on o.organization_id=l.organization_id and o.id=l.order_id
    left join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    where l.organization_id=${org} and l.id=${input.line} and not l.is_deleted
      and nullif(btrim(l.source_item),'') is null
      ${demo ? tx`and l.source_key='DEMO:100' and exists(select from peran.organizations
        where id=${org} and name='Hermin Co. · Démo Peran')` : tx``}`;
  if (!line) throw Error("NO_RECORD");
  // Keep hyphens, leading zeroes, dots and slashes. Never match PP-12 inside PP-121.
  const lookup = typeof input.lookup==="string" ? input.lookup.trim() : "";
  const candidates = await tx<Candidate[]>`
    with known as (
      select distinct item_id from peran.item_matches
      where organization_id=${org} and source_key=${line.source_key} and supplier_id=${line.supplier}
        and site_id=${line.site} and remembered and md5(label)=md5(${line.label}) and label=${line.label}
    )
    select i.code,i.name,k.item_id is not null as remembered
    from peran.items i left join known k on k.item_id=i.id
    where i.organization_id=${org} and ${lookup ? tx`i.code=${lookup}` : tx`(k.item_id is not null or
      upper(i.code)=any(regexp_split_to_array(${line.label},'[^[:alnum:]_./+-]+')))`}
    order by remembered desc,i.code limit 21`;
  return {preview:{snapshot:line.snapshot,site:line.site,supplier:line.supplier,text:line.text,
    linked:line.linked,writable:writable && line.linked===null,candidates} satisfies MatchPreview};
}
