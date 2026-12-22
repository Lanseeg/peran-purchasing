import type { TransactionSql } from "postgres";

export type Item = {id:string;code:string;name:string;sub:string|null;notes:string|null;revision:number};
export type ItemChange = Pick<Item,"code"|"name"|"sub"|"notes"> & (
  {operation:"create"} | {operation:"edit";id:string;revision:number}
);
export type ItemFilter = {query:string;scope:string;page:number};
const uuid = (v:unknown)=>typeof v==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);

export async function itemDirectory(tx:TransactionSql, org:string, input?:Partial<ItemFilter>) {
  const query = typeof input?.query==="string" ? input.query.trim().slice(0,200) : "";
  const scope = typeof input?.scope==="string" && (input.scope==="none" || uuid(input.scope)) ? input.scope : "";
  const requested = typeof input?.page==="number" && Number.isSafeInteger(input.page) ? input.page : 1;
  const branch = !scope ? tx`true` : scope==="none" ? tx`subcategory_id is null` : tx`subcategory_id=${scope}`;
  const where = tx`organization_id=${org} and ${branch}
    and (strpos(lower(code),lower(${query}))>0 or strpos(lower(name),lower(${query}))>0)`;
  const [{matches}] = await tx<{matches:number}[]>`select count(*)::int matches from peran.items where ${where}`;
  const pages = Math.max(1,Math.ceil(matches/25));
  const page = Math.max(1,Math.min(pages,requested));
  const rows = await tx<Item[]>`select id,code,name,subcategory_id as sub,notes,revision
    from peran.items where ${where} order by (code=${query}) desc,code limit 25 offset ${(page-1)*25}`;
  return {rows,matches,pages,filter:{query,scope,page}};
}

export async function saveItem(tx:TransactionSql, org:string, input:ItemChange) {
  if (!input || typeof input.name!=="string" || typeof input.code!=="string" ||
    (input.notes!==null && typeof input.notes!=="string")) throw Error("INVALID_ITEM");
  const code = input.code.trim();
  const name = input.name.trim();
  const notes = input.notes?.trim() || null;
  const {operation,sub} = input;
  if (!name || name.length>200 || !code || code.length>80 || /\p{Cc}/u.test(code+name) ||
      (notes && (notes.length>2000 || notes.includes("\0"))) ||
      (sub!==null && !uuid(sub))) throw Error("INVALID_ITEM");
  if (sub!==null) {
    const [leaf] = await tx`select id from peran.subcategories where organization_id=${org} and id=${sub}`;
    if (!leaf) throw Error("INVALID_ITEM");
  }
  if (operation==="create") {
    const [created] = await tx`insert into peran.items(organization_id,code,name,subcategory_id,notes)
      values(${org},${code},${name},${sub},${notes})
      on conflict (organization_id,code) do nothing returning id`;
    if (!created) throw Error("DUPLICATE_ITEM");
  } else if (operation==="edit" && uuid(input.id) && Number.isSafeInteger(input.revision)) {
    const [updated] = await tx`update peran.items set name=${name},subcategory_id=${sub},notes=${notes}
      where organization_id=${org} and id=${input.id} and code=${code} and revision=${input.revision}
      returning id`;
    if (!updated) throw Error("STALE_ITEM");
  } else throw Error("INVALID_ITEM");
}
