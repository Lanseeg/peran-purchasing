import type { TransactionSql } from "postgres";

type Location = {id:string;code:string;name:string;address:string|null;city:string|null;country:string|null};
type Contact = {id:string;name:string;job:string|null;email:string|null;phone:string|null;location:string|null};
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
  // Serialize additions with archiving and duplicate checks for this supplier only.
  const [s] = await tx`select id,archived,revision from peran.suppliers
    where organization_id=${org} and code=${code} ${change ? tx`for update` : tx``}`;
  if (!s || revision !== s.revision || (change && s.archived)) throw Error("STALE_SUPPLIER");
  if (change) {
    const name = field(change.name,200);
    if (!name) throw Error("INVALID_ENTRY");
    if (change.kind === "location") {
      const key = field(change.code,80);
      if (!key) throw Error("INVALID_ENTRY");
      const [created] = await tx`insert into peran.supplier_locations
        (organization_id,supplier_id,code,name,address,city,country)
        values (${org},${s.id},${key},${name},${field(change.address,300)},
          ${field(change.city,120)},${field(change.country,100)})
        on conflict (organization_id,supplier_id,code) do nothing returning id`;
      if (!created) throw Error("DUPLICATE_ENTRY");
    } else if (change.kind === "contact") {
      const email = field(change.email,254);
      const phone = field(change.phone,50);
      const location = field(change.location,36);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("INVALID_ENTRY");
      if (location && !(await tx`select id from peran.supplier_locations where organization_id=${org}
        and supplier_id=${s.id} and id::text=${location}`).length) throw Error("INVALID_ENTRY");
      const [duplicate] = await tx`select id from peran.supplier_contacts
        where organization_id=${org} and supplier_id=${s.id} and lower(name)=lower(${name})
        and location_id is not distinct from ${location}::uuid
        and lower(email) is not distinct from lower(${email}::text)
        and phone is not distinct from ${phone}::text limit 1`;
      if (duplicate) throw Error("DUPLICATE_ENTRY");
      await tx`insert into peran.supplier_contacts
        (organization_id,supplier_id,name,location_id,job_title,email,phone)
        values (${org},${s.id},${name},${location},${field(change.job,120)},${email},${phone})`;
    } else throw Error("INVALID_ENTRY");
  }
  const locations = await tx<Location[]>`select id,code,name,address,city,country
    from peran.supplier_locations where organization_id=${org} and supplier_id=${s.id} order by code`;
  const contacts = await tx<Contact[]>`select id,name,job_title as job,email,phone,location_id as location
    from peran.supplier_contacts where organization_id=${org} and supplier_id=${s.id} order by name,id`;
  return {locations,contacts};
}
