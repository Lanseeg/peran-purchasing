import type {TransactionSql} from "postgres";
import {resetData} from "./reset-data.ts";

const demo="dd08d32b-78fb-4666-a68d-5b63a633c701";

// Private server connection. Include inactive memberships in the ownership check.
export async function deletionPlan(tx:TransactionSql,actor:string){
  return tx<{id:string;name:string;alone:boolean}[]>`
    select o.id,o.name,not exists(select from peran.memberships other
      where other.organization_id=o.id and other.user_id<>${actor}) and o.id<>${demo} as alone
    from peran.memberships m join peran.organizations o on o.id=m.organization_id
    where m.user_id=${actor} and m.active and m.role='admin'
      and not exists(select from peran.memberships other where other.organization_id=o.id
        and other.user_id<>${actor} and other.active and other.role='admin')
    order by o.id`;
}

// Only after password reauthentication, in a serializable transaction.
export async function removeOrganization(tx:TransactionSql,actor:string,id:string,name:string){
  if(!id||id===demo||!name)throw Error("DENIED");
  const [org]=await tx`select id from peran.organizations where id=${id} and name=${name} for update`;
  if(!org||!(await deletionPlan(tx,actor)).some(row=>row.id===id&&row.alone))throw Error("DENIED");
  await resetData(tx,actor,id,name,"catalog");
  await tx`delete from peran.fx_rates where organization_id=${id}`;
  await tx`delete from peran.fx_settings where organization_id=${id}`;
  await tx`delete from peran.memberships where organization_id=${id} and user_id=${actor}`;
  const removed=await tx`delete from peran.organizations where id=${id} returning id`;
  if(removed.length!==1)throw Error("DENIED");
  return {reset:true};
}

export async function removeAccount(tx:TransactionSql,actor:string,email:string){
  const [account]=await tx`select id from auth.users where id=${actor} and email=${email} for update`;
  if(!account)throw Error("DENIED");
  await tx`select o.id from peran.organizations o join peran.memberships m on m.organization_id=o.id
    where m.user_id=${actor} order by o.id for update of o,m`;
  if((await deletionPlan(tx,actor)).length)throw Error("LAST_ADMIN");
  await tx`delete from peran.tree_undo where actor=${actor} or changes::text like '%'||${actor}::text||'%'`;
  await tx`update peran.site_details set details=jsonb_set(details,'{buyers}',(details->'buyers')-${actor}::text),
    revision=revision+1 where details->'buyers' ? ${actor}::text`;
  // Non-null audit fields on shared records must survive without an account link.
  for(const [table,column] of [["import_profiles","created_by"],["import_runs","created_by"],
    ["import_runs","applied_by"],["import_journal","reversed_by"],["fx_rates","recorded_by"],
    ["fx_delegations","granted_by"],["item_matches","decided_by"]]){
    await tx`update peran.${tx(table)} set ${tx(column)}=gen_random_uuid() where ${tx(column)}=${actor}`;
  }
  // FK cascades remove memberships, personal preferences, favorites, scopes and sessions.
  const removed=await tx`delete from auth.users where id=${actor} returning id`;
  if(removed.length!==1)throw Error("DENIED");
  return {reset:true};
}
