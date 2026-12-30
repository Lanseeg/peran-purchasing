import {renameSiteProfiles} from "./profile-library.ts";
import type {TransactionSql} from "postgres";

export const roles=["viewer","buyer","admin"] as const;
type Role=typeof roles[number];
export type Member={id:string;email:string|null;role:Role;active:boolean};
export const siteFields=["address","postcode","city","country","siret","vat","account"] as const;
export type Plant={previousCode?:string;archived?:boolean;latitude?:number|null;longitude?:number|null;id:string;code:string;name:string;revision:number;details:Partial<Record<typeof siteFields[number],string>>&{buyers?:string[]}};
export type AdminChange=
  | {kind:"scope";family:string|null;buyers:string[];previous:string}
  | {kind:"plantArchive";id:string;archived:boolean}
  | {kind:"plant";plant:Plant}
  | {kind:"create";name:string}
  | {kind:"rename";name:string;previous:string}
  | {kind:"add";email:string;role:Role}
  | {kind:"update";id:string;role:Role;active:boolean;previous:{role:Role;active:boolean}};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const demo="dd08d32b-78fb-4666-a68d-5b63a633c701";

// Server-only transaction. Authenticated users have no direct write grants on memberships.
// The actor must come from the verified session. Never rely on roles sent by the client.
export async function administer(tx:TransactionSql,org:string,actor:string,change?:AdminChange,
  eligible:(id:string)=>boolean=()=>true){
  if(typeof org!=="string"||!uuid.test(org)||org===demo)throw Error("DENIED");
  const [access]=await tx`select o.name from peran.organizations o join peran.memberships m
    on m.organization_id=o.id where o.id=${org} and m.user_id=${actor} and m.active and m.role='admin'
    ${change?tx`for update of o,m`:tx``}`;
  if(!access)throw Error("DENIED");
  let name:string=access.name;
  if(change){
    if(change.kind==="create"||change.kind==="rename"){
      const next=typeof change.name==="string"?change.name.trim():"";
      if(!next||next.length>120||/[\x00-\x1f]/.test(next))throw Error("ADMIN_INVALID");
      if(change.kind==="create"){
        const [created]=await tx`insert into peran.organizations(name) values(${next}) returning id`;
        await tx`insert into peran.memberships(organization_id,user_id,role,active) values(${created.id},${actor},'admin',true)`;
        return {created:created.id as string};
      }
      if(change.previous!==name)throw Error("ADMIN_STALE");
      await tx`update peran.organizations set name=${next} where id=${org}`;
      name=next;
    }else if(change.kind==="scope"){
      const {family,buyers}=change;
      if(family!==null&&(typeof family!=="string"||!uuid.test(family))||!Array.isArray(buyers)||buyers.some(id=>typeof id!=="string"||!uuid.test(id)))throw Error("ADMIN_INVALID");
      if(family&&!(await tx`select id from peran.families where organization_id=${org} and id=${family} and not archived for update`).length)throw Error("ADMIN_STALE");
      const valid=await tx`select user_id from peran.memberships where organization_id=${org} and active and role in ('buyer','admin')`;
      if(buyers.some(id=>!valid.some(m=>m.user_id===id)))throw Error("ADMIN_INVALID");
      const existing=await tx`select s.user_id from peran.buyer_scopes s join peran.memberships m using(organization_id,user_id) where s.organization_id=${org} and family_id is not distinct from ${family}::uuid and m.active and m.role in ('buyer','admin') order by s.user_id`;
      if(existing.map(r=>r.user_id).join()!==change.previous)throw Error("ADMIN_STALE");
      await tx`delete from peran.buyer_scopes where organization_id=${org} and family_id is not distinct from ${family}::uuid`;
      if(buyers.length)await tx`insert into peran.buyer_scopes(organization_id,family_id,user_id) select ${org},${family},unnest(${[...new Set(buyers)]}::uuid[])`;
    }else if(change.kind==="plantArchive"){
      if(typeof change.archived!=="boolean"||!uuid.test(change.id))throw Error("ADMIN_INVALID");
      const [changed]=await tx`update peran.sites set archived=${change.archived}
        where organization_id=${org} and id=${change.id} and archived<>${change.archived} returning id`;
      if(!changed)throw Error("ADMIN_STALE");
    }else if(change.kind==="plant"){
      const p=change.plant;
      const clean=(v:string,max=180)=>{
        if(typeof v!=="string"||v.length>max||/[\x00-\x1f]/.test(v))throw Error("ADMIN_INVALID");
        return v.trim();
      };
      if(!p?.details||!Array.isArray(p.details.buyers)||p.details.buyers.some(id=>typeof id!=="string"||!uuid.test(id)))throw Error("ADMIN_INVALID");
      const code=clean(p.code,60).toUpperCase(),label=clean(p.name,120);
      if(!code||code==="*"||!label)throw Error("ADMIN_INVALID");
      const buyers=[...new Set(p.details.buyers)];
      const valid=await tx`select user_id from peran.memberships where organization_id=${org} and active and role in ('buyer','admin')`;
      if(buyers.some(id=>!valid.some(m=>m.user_id===id)))throw Error("ADMIN_INVALID");
      const details=JSON.stringify({...Object.fromEntries(siteFields.map(k=>[k,clean(p.details[k]??"")])),buyers});
      const lat=p.latitude??null,lon=p.longitude??null;
      if((lat===null)!==(lon===null)||lat!==null&&(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon!)>180))throw Error("ADMIN_INVALID");
      const previous=p.id?clean(p.previousCode??p.code,60):code;
      if(p.id&&previous!==code){
        const [site]=await tx`select code from peran.sites where organization_id=${org} and id=${p.id} and not archived for update`;
        if(site?.code!==previous)throw Error("ADMIN_STALE");
        if((await tx`select 1 from peran.sites where organization_id=${org} and id<>${p.id} and upper(code)=${code}`).length)
          throw Error("ADMIN_SITE_CODE");
        await renameSiteProfiles(tx,org,actor,previous,code);
      }
      const [row]=p.id?await tx`update peran.sites set code=${code},name=${label},latitude=${lat},longitude=${lon} where not archived and organization_id=${org} and id=${p.id} and code=${previous} returning id`:
        await tx`insert into peran.sites(organization_id,code,name,latitude,longitude) values(${org},${code},${label},${lat},${lon}) on conflict do nothing returning id`;
      if(!row)throw Error("ADMIN_STALE");
      const [saved]=await tx`insert into peran.site_details(organization_id,site_id,details)
        values(${org},${row.id},${details}::text::jsonb) on conflict(organization_id,site_id) do update
        set details=excluded.details,revision=site_details.revision+1 where site_details.revision=${p.revision} returning revision`;
      if(!saved||saved.revision!==p.revision+1)throw Error("ADMIN_STALE");
    }else if(change.kind==="add"){
      if(!roles.includes(change.role)||typeof change.email!=="string"||change.email.length>320||!change.email.trim())
        throw Error("ADMIN_INVALID");
      const users=await tx`select id from auth.users where lower(email)=lower(${change.email.trim()})
        and email_confirmed_at is not null and deleted_at is null and not coalesce(is_anonymous,false)
        and (banned_until is null or banned_until<=now()) limit 2`;
      if(users.length!==1||!eligible(users[0].id))throw Error("ADMIN_ACCOUNT");
      const added=await tx`insert into peran.memberships(organization_id,user_id,role,active)
        values(${org},${users[0].id},${change.role},true) on conflict do nothing returning user_id`;
      if(!added.length)throw Error("ADMIN_STALE");
    }else if(change.kind==="update"){
      if(typeof change.id!=="string"||!uuid.test(change.id)||change.id===actor||!roles.includes(change.role)||
        typeof change.active!=="boolean"||!roles.includes(change.previous?.role)||typeof change.previous.active!=="boolean")
        throw Error("ADMIN_INVALID");
      if(change.active&&(!eligible(change.id)||!(await tx`select id from auth.users
        where id=${change.id} and email_confirmed_at is not null and deleted_at is null
          and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=now())`).length))
        throw Error("ADMIN_ACCOUNT");
      // The acting admin stays active, including during simultaneous changes.
      const updated=await tx`update peran.memberships set role=${change.role},active=${change.active}
        where organization_id=${org} and user_id=${change.id} and user_id<>${actor}
          and role=${change.previous.role} and active=${change.previous.active} returning user_id`;
      if(!updated.length)throw Error("ADMIN_STALE");
    }else throw Error("ADMIN_INVALID");
  }
  const members=await tx<Member[]>`select m.user_id as id,u.email,m.role,m.active
    from peran.memberships m join auth.users u on u.id=m.user_id
    where m.organization_id=${org} order by m.active desc,lower(u.email),m.user_id`;
  const sites=await tx<Plant[]>`select s.id,s.code,s.name,s.archived,s.latitude,s.longitude,coalesce(d.details,'{}'::jsonb) details,coalesce(d.revision,0) revision
    from peran.sites s left join peran.site_details d on d.organization_id=s.organization_id and d.site_id=s.id
    where s.organization_id=${org} order by s.code`;
  const families=await tx`select id,name from peran.families where organization_id=${org} and not archived order by name`;
  const scopes=await tx`select s.family_id,s.user_id from peran.buyer_scopes s join peran.memberships m using(organization_id,user_id) where s.organization_id=${org} and m.active and m.role in ('buyer','admin') order by s.user_id`;
  return {name,members,sites,families,scopes};
}
