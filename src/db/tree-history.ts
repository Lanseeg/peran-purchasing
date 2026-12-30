import type {TransactionSql} from "postgres";
import {createHash} from "node:crypto";
import {saveItem,type ItemChange} from "./items.ts";
import {saveSegment,type SegmentChange} from "./segments.ts";

const fields={
 families:["name","archived"],categories:["name","archived","family_id"],
 subcategories:["name","archived","category_id","parent_sub_id"],items:["name","subcategory_id","notes"],
 group_destinations:["subcategory_id","curated"],classification_rules:["subcategory_id"]
} as const;
type Table=keyof typeof fields;
type Row={id:string;[key:string]:string|boolean|null};
const tables=Object.keys(fields) as Table[];
async function snapshot(tx:TransactionSql,org:string){
  const rows={} as Record<Table,Row[]>;
  for(const key of tables){
    rows[key]=await tx<Row[]>`select id,xmin::text as version,${tx([...fields[key]])}
      from peran.${tx(key)} where organization_id=${org} order by id`;
  }
  // Keep the pre-migration snapshot hash for unchanged, flat trees. A missing
  // parent is restored as SQL NULL by jsonb_populate_recordset.
  for(const row of rows.subcategories)if(row.parent_sub_id===null)delete row.parent_sub_id;
  const scopes=await tx`select family_id,user_id from peran.buyer_scopes where organization_id=${org} and family_id is not null order by family_id,user_id`;
  const runs=await tx`select id,xmin::text from peran.import_runs where organization_id=${org} order by id`;
  // xmin already detects note edits. Preserve the digest of earlier undo records.
  const stamp=createHash("sha256").update(JSON.stringify([rows,scopes,runs],(key,value)=>key==="notes"?undefined:value)).digest("hex");
  return {rows,scopes,stamp};
}
type Changes={updates:Partial<Record<Table,Row[]>>;created:Partial<Record<Table,string[]>>;scopes?:{family_id:string;user_id:string}[]};
async function restore(tx:TransactionSql,org:string,changes:Changes){
  for(const key of tables){
    const previous=changes.updates[key];
    if(!previous?.length)continue;
    const keys=fields[key].filter(c=>Object.hasOwn(previous[0],c)||c==="parent_sub_id");
    const columns=keys.map(c=>'"'+c+'"').join(",");
    await tx`update peran.${tx(key)} t set (${tx.unsafe(columns)})=row(${tx.unsafe(keys.map(c=>'p."'+c+'"').join(","))})
      from jsonb_populate_recordset(null::peran.${tx(key)},${JSON.stringify(previous)}::jsonb) p
      where t.organization_id=${org} and t.id=p.id`;
  }
  if(changes.scopes){
    await tx`delete from peran.buyer_scopes where organization_id=${org} and family_id is not null`;
    if(changes.scopes.length)await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id)
      select ${org},family_id,user_id from jsonb_to_recordset(${JSON.stringify(changes.scopes)}::jsonb) as s(family_id uuid,user_id uuid)`;
  }
  for(const key of ["subcategories","categories","families"] as const){
    const ids=changes.created[key];
    if(ids?.length)await tx`delete from peran.${tx(key)} where organization_id=${org} and id=any(${ids}::uuid[])`;
  }
}

// Called only after the account route verifies the authenticated buyer/admin and excludes demo.
// Keep private snapshots out of the authenticated role and run ordinary changes under RLS.
export async function editTree(tx:TransactionSql,org:string,actor:string,input:SegmentChange|{operation:"itemEdit";change:ItemChange}){
  await tx`select pg_advisory_xact_lock(hashtextextended('segments:' || ${org}::text,0))`;
  await tx`set local role none`;
  const before=await snapshot(tx,org);
  if(input?.operation==="undo"){
    const [last]=await tx`select token,changes,stamp from peran.tree_undo where organization_id=${org} and actor=${actor} for update`;
    if(!last||last.token!==input.token||last.stamp!==before.stamp)throw Error("STALE_SEGMENT");
    await restore(tx,org,last.changes);
    await tx`delete from peran.tree_undo where organization_id=${org}`;
  }else{
    await tx`set local role authenticated`;
    if(input.operation==="itemEdit")await saveItem(tx,org,input.change);
    else await saveSegment(tx,org,input);
    await tx`set local role none`;
    const after=await snapshot(tx,org);
    const changes:Changes={updates:{},created:{}};
    for(const key of tables){
      const ids=new Map(before.rows[key].map(row=>[row.id,row]));
      for(const row of after.rows[key]){
        const old=ids.get(row.id);
        if(!old)(changes.created[key]??=[]).push(row.id);
        else if(fields[key].some(c=>old[c]!==row[c]))(changes.updates[key]??=[]).push(old);
      }
    }
    if(JSON.stringify(before.scopes)!==JSON.stringify(after.scopes))changes.scopes=[...before.scopes] as Changes["scopes"];
    await tx`insert into peran.tree_undo(organization_id,actor,stamp,changes)
      values(${org},${actor},${after.stamp},${JSON.stringify(changes)}::jsonb)
      on conflict(organization_id) do update set token=excluded.token,actor=excluded.actor,stamp=excluded.stamp,changes=excluded.changes`;
  }
  await tx`set local role authenticated`;
}

export async function treePeople(tx:TransactionSql,org:string,actor:string,family?:string){
  const [member]=await tx`select role from peran.memberships where organization_id=${org} and user_id=${actor} and active`;
  if(!member)throw Error("DENIED");
  const [last]=await tx`select token from peran.tree_undo where organization_id=${org} and actor=${actor}`;
  const admin=member.role==="admin"&&org!=="dd08d32b-78fb-4666-a68d-5b63a633c701";
  if(!family)return {token:last?.token,people:[],admin};
  const people=await tx`select m.user_id id,u.email,bool_or(s.family_id is null and s.user_id is not null) inherited,
    coalesce(bool_or(s.family_id=${family}),false) assigned
    from peran.memberships m join auth.users u on u.id=m.user_id
    left join peran.buyer_scopes s on s.organization_id=m.organization_id and s.user_id=m.user_id and (s.family_id is null or s.family_id=${family})
    where m.organization_id=${org} and m.active and m.role in ('buyer','admin') and (${admin} or s.user_id is not null)
    group by m.user_id,u.email order by m.user_id`;
  return {token:last?.token,people,admin};
}
