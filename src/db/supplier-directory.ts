import {additionalPhones} from "./extra-phones.ts";
import type { TransactionSql } from "postgres";

export type Filter = { query: string; archived: boolean; page: number };
export type Supplier = {
  code:string; name:string; phone?:string|null; extraPhones?:string[]; archived:boolean; revision:number; orders:number; articles:number;
};
export type Bulk = {operation:"archiveMany"; rows:{code:string;revision:number}[]};
export type Edit = {code:string; revision:number} & (
  {operation:"rename"; name:string;phone?:string;extraPhones?:string[]} | {operation:"archive" | "restore"}
);

export async function directory(tx: TransactionSql, org: string, input?: Partial<Filter>) {
  const query = typeof input?.query === "string" ? input.query.trim().slice(0,200) : "";
  const archived = input?.archived === true;
  const requested = typeof input?.page === "number" && Number.isSafeInteger(input.page)
    ? Math.max(input.page,1) : 1;
  // Literal substring: ERP codes may contain '%' and '_'.
  const where = tx`organization_id=${org} and archived=${archived}
    and (strpos(lower(code),lower(${query}))>0 or strpos(lower(name),lower(${query}))>0)`;
  const [{matches}] = await tx<{matches:number}[]>`select count(*)::int matches
    from peran.suppliers where ${where}`;
  const pages = Math.max(1,Math.ceil(matches / 25));
  const page = Math.min(requested,pages);
  const rows = await tx<Supplier[]>`
    select s.code,s.name,to_jsonb(s)->>'phone' as phone,to_jsonb(s)->'extra_phones' as "extraPhones",s.archived,s.revision,
      (select count(*)::int from peran.purchase_orders o
        where o.organization_id=s.organization_id and o.supplier_id=s.id and exists
          (select from peran.purchase_order_lines l where l.organization_id=o.organization_id
            and l.order_id=o.id and not l.is_deleted)) orders,
      (select count(*)::int from (
        select item_id from peran.supplier_items where organization_id=s.organization_id and supplier_id=s.id
        union
        select l.item_id from peran.purchase_orders o join peran.purchase_order_lines l
          on l.organization_id=o.organization_id and l.order_id=o.id
        where o.organization_id=s.organization_id and o.supplier_id=s.id and not l.is_deleted and l.item_id is not null
      ) linked) articles
    from (select * from peran.suppliers where ${where}
          order by (code=${query}) desc,code limit 25 offset ${(page-1)*25}) s order by s.code`;
  const firstImport=!matches && !archived && !query &&
    !(await tx`select 1 from peran.suppliers where organization_id=${org} limit 1`).length;
  return {firstImport,rows, matches, pages, filter:{query,archived,page}};
}

export async function editSupplier(tx:TransactionSql, org:string, value:unknown) {
  if (!value || typeof value !== "object") throw Error("INVALID_SUPPLIER");
  if ((value as Bulk).operation==="archiveMany") {
    const {rows}=value as Bulk;
    if(!Array.isArray(rows) || !rows.length || rows.length>25 ||
      rows.some(r=>!r || typeof r.code!=="string" || !r.code || !Number.isSafeInteger(r.revision) || r.revision<1) ||
      new Set(rows.map(r=>r.code)).size!==rows.length) throw Error("INVALID_SUPPLIER");
    const targets=rows.map(({code,revision})=>({code,revision}));
    const changed=await tx`update peran.suppliers s set archived=true
      from jsonb_to_recordset(${JSON.stringify(targets)}::text::jsonb) d(code text,revision int)
      where s.organization_id=${org} and not s.archived and s.code=d.code and s.revision=d.revision returning s.code`;
    if(changed.length!==rows.length) throw Error("STALE_SUPPLIER");
    return;
  }
  const input = value as Edit;
  const {code,revision,operation} = input;
  if (typeof code !== "string" || !code || !Number.isSafeInteger(revision) || revision < 1 ||
      !["rename","archive","restore"].includes(operation)) throw Error("INVALID_SUPPLIER");
  const name = operation === "rename" && typeof input.name === "string" ? input.name.trim() : "";
  if (operation === "rename" && (!name || name.length>200 || /\p{Cc}/u.test(name)))
    throw Error("INVALID_SUPPLIER");
  const phone=operation==="rename"?input.phone:undefined;
  if(phone!==undefined&&(typeof phone!=="string"||phone.length>50||/\p{Cc}/u.test(phone)))throw Error("INVALID_SUPPLIER");
  const extra=operation==="rename"?additionalPhones(input.extraPhones):undefined;
  const change = operation === "rename" ? phone===undefined?tx`name=${name}`:tx`name=${name},phone=${phone.trim()||null}` : tx`archived=${operation==="archive"}`;
  const [updated] = await tx`update peran.suppliers set ${change}${extra?tx`,extra_phones=${JSON.stringify(extra)}::jsonb`:tx``}
    where organization_id=${org} and code=${code} and revision=${revision}
      and archived=${operation==="restore"} returning revision`;
  if (!updated) throw Error("STALE_SUPPLIER");
}
