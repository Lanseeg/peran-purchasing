import {additionalPhones} from "./extra-phones.ts";
import type { TransactionSql } from "postgres";

type Entry = {id:string;archived:boolean;revision:number};
type Location = Entry & {siren:string|null;siret:string|null;vat:string|null;account:string|null;terms:string|null;code:string;name:string;address:string|null;city:string|null;postcode:string|null;latitude:string|null;longitude:string|null;country:string|null};
type Contact = Entry & {name:string;icon:string|null;postcode:string|null;job:string|null;email:string|null;phone:string|null;extraPhones?:string[];teams:string|null;location:string|null};
export type Details = {savedId?:string;locations:Location[];contacts:Contact[]};

function field(raw:unknown, limit:number) {
  if (raw == null) return null;
  if (typeof raw !== "string" || raw.length > limit || /[\p{Cc}]/u.test(raw)) throw Error("INVALID_ENTRY");
  return raw.trim() || null;
}

// The caller has already set the local authenticated role and verified membership.
export function accounting(change:Record<string,unknown>){
  const siret=field(change.siret,24)?.replace(/\s/g,"")||null;
  const siren=field(change.siren,20)?.replace(/\s/g,"")||siret?.slice(0,9)||null;
  if((siret&&!/^\d{14}$/.test(siret))||(siren&&!/^\d{9}$/.test(siren))||
    (siren&&siret&&!siret.startsWith(siren)))throw Error("INVALID_ENTRY");
  return {siren,siret,vat:field(change.vat,40),account:field(change.account,80),terms:field(change.terms,120)};
}

export function teamsLink(raw:unknown){
  const value=field(raw,2048);
  if(!value)return null;
  let url:URL;
  try{url=new URL(value);}catch{throw Error("INVALID_ENTRY");}
  if(!["https://teams.microsoft.com","https://teams.cloud.microsoft","https://teams.live.com","https://teams.ms"].includes(url.origin)
    ||url.username||url.password||url.href.length>2048)throw Error("INVALID_ENTRY");
  return url.href;
}

export async function partners(tx:TransactionSql, org:string, code:unknown, revision:unknown,
  change?:Record<string,unknown>):Promise<Details> {
  if (typeof code !== "string" || !Number.isInteger(revision)) throw Error("INVALID_ENTRY");
  // Serialize writes with archiving and duplicate checks for this supplier only.
  const [s] = await tx`select id,archived,revision from peran.suppliers
    where organization_id=${org} and code=${code} ${change ? tx`for update` : tx``}`;
  if (!s || revision !== s.revision || (change && s.archived)) throw Error("STALE_SUPPLIER");
  let savedId:string|undefined;
  if (change) {
    const {operation = "create",kind} = change;
    if (kind !== "location" && kind !== "contact") throw Error("INVALID_ENTRY");
    const table = kind === "location" ? tx`peran.supplier_locations` : tx`peran.supplier_contacts`;
    const creating = operation === "create";
    const id = creating ? null : field(change.id,36);
    if (!creating && (!id || !Number.isInteger(change.revision))) throw Error("INVALID_ENTRY");
    savedId=id??undefined;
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
      const postcode=field(change.postcode,20);
      if (change.kind === "location") {
        const {siren,siret,vat,account,terms}=accounting(change);
        const lat=field(change.latitude,24)?.replace(",",".")??null;
        const lon=field(change.longitude,24)?.replace(",",".")??null;
        if((lat===null)!==(lon===null)||[lat,lon].some((v,i)=>v!==null&&(!/^-?\d+(\.\d+)?$/.test(v)||Math.abs(+v)>(i?180:90))))throw Error("INVALID_ENTRY");
        const address = field(change.address,300);
        const city = field(change.city,120);
        const country = field(change.country,100);
        if (!creating) {
          const [row] = await tx`update peran.supplier_locations set name=${name},
            siren=${siren},siret=${siret},vat=${vat},account_code=${account},payment_terms=${terms},
            postcode=${postcode},latitude=${lat},longitude=${lon},address=${address},city=${city},country=${country}
            where ${target} and not archived returning id`;
          if (!row) throw Error("STALE_ENTRY");
        } else {
          const key = field(change.code,80);
          if (!key) throw Error("INVALID_ENTRY");
          const [created] = await tx`insert into peran.supplier_locations
            (organization_id,supplier_id,code,name,address,city,country,postcode,latitude,longitude,siren,siret,vat,account_code,payment_terms)
            values (${org},${s.id},${key},${name},${address},${city},${country},${postcode},${lat},${lon},${siren},${siret},${vat},${account},${terms})
            on conflict (organization_id,supplier_id,code) do nothing returning id`;
          savedId=created?.id;
          if (!created) throw Error("DUPLICATE_ENTRY");
        }
      } else {
        const email = field(change.email,254);
        const teams=teamsLink(change.teams);
        const extra=additionalPhones(change.extraPhones,"INVALID_ENTRY");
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
        const icon=field(change.icon,20);
        if(icon&&!["finance","logistics","sales","quality","methods","technical","legal"].includes(icon))throw Error("INVALID_ENTRY");
        const job = field(change.job,120);
        if (!creating) {
          const [row] = await tx`update peran.supplier_contacts set name=${name},job_title=${job},
            function_icon=${icon},postcode=${postcode},email=${email},phone=${phone},${extra?tx`extra_phones=${JSON.stringify(extra)}::jsonb,`:tx``}${change.teams===undefined?tx``:tx`teams_url=${teams},`}location_id=${location}
            where ${target} and not archived returning id`;
          if (!row) throw Error("STALE_ENTRY");
        } else {
          const [created]=await tx`insert into peran.supplier_contacts
            (organization_id,supplier_id,name,location_id,job_title,email,phone,postcode,function_icon,teams_url${extra?.length?tx`,extra_phones`:tx``})
            values (${org},${s.id},${name},${location},${job},${email},${phone},${postcode},${icon},${teams}${extra?.length?tx`,${JSON.stringify(extra)}::jsonb`:tx``}) returning id`;
          savedId=created.id;
        }
      }
    }
  }
  const locations = await tx<Location[]>`select id,archived,revision,code,name,address,city,country,postcode,
    to_jsonb(l)->>'siren' as siren,to_jsonb(l)->>'siret' as siret,to_jsonb(l)->>'vat' as vat,
    to_jsonb(l)->>'account_code' as account,to_jsonb(l)->>'payment_terms' as terms,latitude::text,longitude::text
    from peran.supplier_locations l where organization_id=${org} and supplier_id=${s.id} order by code`;
  const contacts = await tx<Contact[]>`select id,archived,revision,name,postcode,function_icon as icon,job_title as job,email,phone,to_jsonb(c)->'extra_phones' as "extraPhones",to_jsonb(c)->>'teams_url' as teams,location_id as location
    from peran.supplier_contacts c where organization_id=${org} and supplier_id=${s.id} order by name,id`;
  return {locations,contacts,savedId};
}
