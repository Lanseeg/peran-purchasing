import type { TransactionSql } from "postgres";
import {singleBC,mapped,duplicates,fields,reconcile,required,type Profile} from "../imports/models.ts";

export type Revision=Profile & {id:string;archived:boolean;date:string};
export type Change={action:"bulk";op:"archive"|"restore"|"delete"|"rename";ids:string[];name?:string}|{action:"save"|"archive"|"restore";profile:Profile};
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
  const statuses=p.formats.statuses;
  if(statuses!==undefined&&(!Array.isArray(statuses)||!statuses.length||statuses.length>100||p.kind!=="orders"||!p.map.includes("deleted")||
    statuses.some(s=>!s||typeof s.deleted!=="boolean"||s.receipt!==undefined&&(s.deleted||!["full","none"].includes(s.receipt))||label(s.value,500)!==s.value)||
    new Set(statuses.map(s=>s.value.toUpperCase())).size!==statuses.length))invalid();
  const currency=p.formats.currency;
  if(currency!==undefined&&(typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency)||p.kind!=="orders"||p.map.includes("currency")))invalid();
  const headers=p.headers.map(h=>label(h,256));
  if(reconcile(headers).ambiguous || duplicates(p.map) || required[p.kind].some(k=>!mapped(p.map,k)&&!(k==="line"&&p.kind==="orders"&&singleBC(headers)))) invalid();
  function scope(k:"item"|"vendor",value:string){
    if(!mapped(p.map,k)) return "";
    return ["local","erp","shared"].includes(value)?value:invalid();
  }
  return {site:label(p.site,60).toUpperCase(),source:label(p.source,80).toUpperCase(),
    variant:label(p.variant,80),kind:p.kind,header:p.header,headers,map:p.map,
    formats:{...(p.formats.yearDayFirst===true?{yearDayFirst:true}:{}),...(statuses?{statuses:statuses.map(({value,deleted,receipt})=>({value,deleted,...(receipt?{receipt}:{})}))}:{}),...(currency?{currency}:{}),decimal:p.formats.decimal,calendar:p.formats.calendar},version:p.version,
    itemScope:scope("item",p.itemScope),vendorScope:scope("vendor",p.vendorScope)};
}

// Keep completed runs linked to their original immutable profile revisions.
export async function renameSiteProfiles(tx:TransactionSql,org:string,actor:string,previous:string,code:string){
  const heads=await tx`select distinct on(source_key,report,variant) source_key,report,variant,revision,column_map
    from peran.import_profiles where organization_id=${org} and locale='und'
    order by source_key,report,variant,revision desc`;
  for(const row of heads){
    const data=row.column_map;
    if(data.schema!==schema||data.deleted||data.profile.site!==previous)continue;
    const variant=JSON.stringify([code,data.profile.variant.toUpperCase()]);
    const target=heads.find(h=>h.variant===variant&&h.source_key===row.source_key&&h.report===row.report);
    if(target&&!target.column_map.deleted)throw Error("ADMIN_SITE_CODE");
    for(const deleted of [false,true]){
      const version=deleted?row.revision+1:(target?.revision??0)+1;
      const profile={...data.profile,site:deleted?previous:code,version};
      const payload={...data,profile,deleted,archived:deleted||!!data.archived};
      const inserted=await tx`insert into peran.import_profiles
        (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
        values (${org},${row.source_key},${row.report},${deleted?row.variant:variant},${version},'und',
          ${profile.header},${JSON.stringify(payload)}::text::jsonb,${actor})
        on conflict do nothing returning id`;
      if(!inserted.length)throw Error("ADMIN_STALE");
    }
  }
}

export async function profileLibrary(tx:TransactionSql,org:Member,change?:Change){
  const writable=["admin","buyer"].includes(org.role) && org.id!=="dd08d32b-78fb-4666-a68d-5b63a633c701";
  if(change?.action==="bulk"){
    if(!writable)throw Error("DENIED");
    const {ids,op}=change;
    if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||
      !["archive","restore","delete","rename"].includes(op)||(op==="rename"&&ids.length!==1))invalid();
    const latest=await tx`select distinct on(source_key,report,variant) * from peran.import_profiles
      where organization_id=${org.id} and locale='und' order by source_key,report,variant,revision desc`;
    const selected=latest.filter(r=>ids.includes(r.id));
    if(selected.length!==ids.length)throw Error("PROFILE_CONFLICT");
    for(const row of selected){
      const data=row.column_map;
      if(data.schema!==schema||data.deleted||!!data.archived!==(op==="delete"||op==="restore"))invalid();
      const p=validate({...data.profile,version:row.revision+1});
      async function append(profile:Profile,archived:boolean,deleted=false){
        const variant=JSON.stringify([profile.site,profile.variant.toUpperCase()]);
        const result=await tx`insert into peran.import_profiles
          (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
          values (${org.id},${profile.source},${profile.kind},${variant},${profile.version},'und',${profile.header},
          ${JSON.stringify({schema,profile,archived,deleted})}::text::jsonb,auth.uid())
          on conflict do nothing returning id`;
        if(!result.length)throw Error("PROFILE_CONFLICT");
      }
      if(op==="rename"){
        const name=label(change.name??"",80);
        if(name.toUpperCase()===p.variant.toUpperCase()){await append({...p,variant:name},false);continue;}
        const target=latest.find(r=>r.source_key===p.source&&r.report===p.kind&&r.variant===JSON.stringify([p.site,name.toUpperCase()]));
        if(target&&!target.column_map.deleted)throw Error("PROFILE_CONFLICT");
        await append({...p,variant:name,version:(target?.revision??0)+1},false);
      }
      await append(p,op!=="restore",op==="delete"||op==="rename");
    }
  }else if(change){
    if(!writable) throw Error("DENIED");
    if(!["save","archive","restore"].includes(change.action)) invalid();
    let p=validate(change.profile);
    // The existing unique key includes variant. Encode site and model name without separator collisions.
    const variant=JSON.stringify([p.site,p.variant.toUpperCase()]);
    const [last]=await tx`select revision,column_map from peran.import_profiles
      where organization_id=${org.id} and source_key=${p.source} and report=${p.kind}
      and variant=${variant} and locale='und' order by revision desc limit 1`;
    if(last?.column_map.deleted){
      if(change.action!=="save"||p.version!==1)throw Error("PROFILE_CONFLICT");
      p.version=last.revision+1;
    }else if(p.version!==(last?.revision??0)+1 || !!last?.column_map.archived!==(change.action==="restore") ||
        (change.action!=="save" && !last)) throw Error("PROFILE_CONFLICT");
    if(change.action!=="save") p=validate({...last.column_map.profile,version:p.version});
    const payload={schema,profile:p,archived:change.action==="archive"};
    await tx`insert into peran.import_profiles
      (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
      values (${org.id},${p.source},${p.kind},${variant},${p.version},'und',${p.header},
        ${JSON.stringify(payload)}::text::jsonb,auth.uid())
      on conflict do nothing returning id`.then(rows=>{if(!rows.length) throw Error("PROFILE_CONFLICT");});
  }
  const rows=await tx`select id,source_key,report,variant,column_map,created_at from peran.import_profiles
    where organization_id=${org.id} and locale='und' and column_map->>'schema'=${schema}
    order by revision desc,created_at desc`;
  const hidden=new Set<string>();
  const history:Revision[]=rows.filter(r=>{
    const key=JSON.stringify([r.source_key,r.report,r.variant]);
    if(r.column_map.deleted)hidden.add(key);
    return !hidden.has(key);
  }).map(r=>({...validate(r.column_map.profile),
    id:r.id,archived:r.column_map.archived===true,date:new Date(r.created_at).toISOString()}));
  const sites=await tx`select code,name from peran.sites where organization_id=${org.id} and not archived order by code`;
  const used=await tx<{source_key:string}[]>`select distinct source_key from peran.purchase_orders where organization_id=${org.id}`;
  const sources=[...new Set([...history.map(p=>p.source),...used.map(p=>p.source_key)].filter(Boolean))].sort();
  return {history,writable,sites,sources};
}
