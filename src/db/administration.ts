import type {TransactionSql} from "postgres";

export const roles=["viewer","buyer","admin"] as const;
type Role=typeof roles[number];
export type Member={id:string;email:string|null;role:Role;active:boolean};
export type AdminChange=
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
  return {name,members};
}
