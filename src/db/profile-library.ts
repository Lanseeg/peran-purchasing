import type { TransactionSql } from "postgres";
import {mapped,duplicates,fields,reconcile,required,type Profile} from "../imports/models.ts";

export type Revision=Profile & {id:string;archived:boolean;date:string};
export type Change={action:"save"|"archive"|"restore";profile:Profile};
type Member={id:string;role:string};
const schema="peran-profile-1";
function invalid():never {throw Error("INVALID_ENTRY");}
function label(value:string,max:number){
  if(typeof value!=="string" || !value.trim() || value.length>max || /[\x00-\x1f]/.test(value)) invalid();
  return value.trim();
}
// Construct the payload explicitly. Never persist file rows, sample cells or filenames.
function validate(p:Profile):Profile {
  if(!p || typeof p.kind!=="string" || !Object.hasOwn(required,p.kind) ||
    !Number.isSafeInteger(p.version) || p.version<1 || !Number.isInteger(p.header) || p.header<1 || p.header>30 ||
    !Array.isArray(p.headers) || !Array.isArray(p.map) || p.map.length!==p.headers.length ||
    p.headers.length>150 || p.map.some(k=>typeof k!=="string" || (k!=="ignore" && !Object.hasOwn(fields,k))) ||
    !p.formats || !["","comma","dot"].includes(p.formats.decimal) || !["","dmy","mdy"].includes(p.formats.calendar)) invalid();
  const headers=p.headers.map(h=>label(h,256));
  if(reconcile(headers).ambiguous || duplicates(p.map) || required[p.kind].some(k=>!mapped(p.map,k))) invalid();
  function scope(k:"item"|"vendor",value:string){
    if(!mapped(p.map,k)) return "";
    return ["local","shared"].includes(value)?value:invalid();
  }
  return {site:label(p.site,60).toUpperCase(),source:label(p.source,80).toUpperCase(),
    variant:label(p.variant,80),kind:p.kind,header:p.header,headers,map:p.map,
    formats:{decimal:p.formats.decimal,calendar:p.formats.calendar},version:p.version,
    itemScope:scope("item",p.itemScope),vendorScope:scope("vendor",p.vendorScope)};
}

export async function profileLibrary(tx:TransactionSql,org:Member,change?:Change){
  const writable=["admin","buyer"].includes(org.role) && org.id!=="dd08d32b-78fb-4666-a68d-5b63a633c701";
  if(change){
    if(!writable) throw Error("DENIED");
    if(!["save","archive","restore"].includes(change.action)) invalid();
    let p=validate(change.profile);
    // The existing unique key includes variant. Encode site and model name without separator collisions.
    const variant=JSON.stringify([p.site,p.variant.toUpperCase()]);
    const [last]=await tx`select revision,column_map from peran.import_profiles
      where organization_id=${org.id} and source_key=${p.source} and report=${p.kind}
      and variant=${variant} and locale='und' order by revision desc limit 1`;
    if(p.version!==(last?.revision??0)+1 || !!last?.column_map.archived!==(change.action==="restore") ||
        (change.action!=="save" && !last)) throw Error("PROFILE_CONFLICT");
    if(change.action!=="save") p=validate({...last.column_map.profile,version:p.version});
    const payload={schema,profile:p,archived:change.action==="archive"};
    await tx`insert into peran.import_profiles
      (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
      values (${org.id},${p.source},${p.kind},${variant},${p.version},'und',${p.header},
        ${JSON.stringify(payload)}::text::jsonb,auth.uid())
      on conflict do nothing returning id`.then(rows=>{if(!rows.length) throw Error("PROFILE_CONFLICT");});
  }
  const rows=await tx`select id,column_map,created_at from peran.import_profiles
    where organization_id=${org.id} and locale='und' and column_map->>'schema'=${schema}
    order by revision desc,created_at desc`;
  const history:Revision[]=rows.map(r=>({...validate(r.column_map.profile),
    id:r.id,archived:r.column_map.archived===true,date:new Date(r.created_at).toISOString()}));
  return {history,writable};
}
