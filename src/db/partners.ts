import type { TransactionSql } from "postgres";

type Entry = {id:string;archived:boolean;revision:number};
type Location = Entry & {code:string;name:string;address:string|null;city:string|null;country:string|null};
type Contact = Entry & {name:string;job:string|null;email:string|null;phone:string|null;location:string|null};
export type Details = {locations:Location[];contacts:Contact[]};

function field(raw:unknown, limit:number) {
  if (raw == null) return null;
  if (typeof raw !== "string" || raw.length > limit || /[\p{Cc}]/u.test(raw)) throw Error("INVALID_ENTRY");
  return raw.trim() || null;
}

// The caller has already set the local authenticated role and verified membership.
export async function partners(tx:TransactionSql, org:string, code:unknown, revision:unknown,
  change?:Record<string,unknown>):Promise<Details> {
  if (typeof code !== "string" || !Number.isInteger(revision)) throw Error("INVALID_ENTRY");
  // Serialize writes with archiving and duplicate checks for this supplier only.
  const [s] = await tx`select id,archived,revision from peran.suppliers
    where organization_id=${org} and code=${code} ${change ? tx`for update` : tx``}`;
  if (!s || revision !== s.revision || (change && s.archived)) throw Error("STALE_SUPPLIER");
  if (change) {
    const {operation = "create",kind} = change;
    if (kind !== "location" && kind !== "contact") throw Error("INVALID_ENTRY");
    const table = kind === "location" ? tx`peran.supplier_locations` : tx`peran.supplier_contacts`;
    const creating = operation === "create";
    const id = creating ? null : field(change.id,36);
    if (!creating && (!id || !Number.isInteger(change.revision))) throw Error("INVALID_ENTRY");
    const target = tx`organization_id=${org} and supplier_id=${s.id} and id::text=${id}
      and revision=${creating ? 0 : Number(change.revision)}`;
    if (operation === "archive" || operation === "restore") {
      const archived = operation === "archive";
      const [row] = await tx`update ${table} set archived=${archived}
        where ${target} and archived <>${archived} returning id`;
      if (!row) throw Error("STALE_ENTRY");
    } else {
      if (!creating && operation !== "edit") throw Error("INVALID_ENTRY");
      const name = field(change.name,200);
      if (!name) throw Error("INVALID_ENTRY");
      if (change.kind === "location") {
        const address = field(change.address,300);
        const city = field(change.city,120);
        const country = field(change.country,100);
        if (!creating) {
          const [row] = await tx`update peran.supplier_locations set name=${name},
            address=${address},city=${city},country=${country}
            where ${target} and not archived returning id`;
          if (!row) throw Error("STALE_ENTRY");
        } else {
          const key = field(change.code,80);
          if (!key) throw Error("INVALID_ENTRY");
          const [created] = await tx`insert into peran.supplier_locations
            (organization_id,supplier_id,code,name,address,city,country)
            values (${org},${s.id},${key},${name},${address},${city},${country})
            on conflict (organization_id,supplier_id,code) do nothing returning id`;
          if (!created) throw Error("DUPLICATE_ENTRY");
        }
      } else {
        const email = field(change.email,254);
        const phone = field(change.phone,50);
        const location = field(change.location,36);
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("INVALID_ENTRY");
        if (location && !(await tx`select id from peran.supplier_locations where organization_id=${org}
          and supplier_id=${s.id} and id::text=${location}`).length) throw Error("INVALID_ENTRY");
        const [duplicate] = await tx`select id from peran.supplier_contacts
          where organization_id=${org} and supplier_id=${s.id} and id::text is distinct from ${id}::text
          and lower(name)=lower(${name})
          and location_id is not distinct from ${location}::uuid
          and lower(email) is not distinct from lower(${email}::text)
          and phone is not distinct from ${phone}::text limit 1`;
        if (duplicate) throw Error("DUPLICATE_ENTRY");
        const job = field(change.job,120);
        if (!creating) {
          const [row] = await tx`update peran.supplier_contacts set name=${name},job_title=${job},
            email=${email},phone=${phone},location_id=${location}
            where ${target} and not archived returning id`;
          if (!row) throw Error("STALE_ENTRY");
        } else {
          await tx`insert into peran.supplier_contacts
            (organization_id,supplier_id,name,location_id,job_title,email,phone)
            values (${org},${s.id},${name},${location},${job},${email},${phone})`;
        }
      }
    }
  }
  const locations = await tx<Location[]>`select id,archived,revision,code,name,address,city,country
    from peran.supplier_locations where organization_id=${org} and supplier_id=${s.id} order by code`;
  const contacts = await tx<Contact[]>`select id,archived,revision,name,job_title as job,email,phone,location_id as location
    from peran.supplier_contacts where organization_id=${org} and supplier_id=${s.id} order by name,id`;
  return {locations,contacts};
}
