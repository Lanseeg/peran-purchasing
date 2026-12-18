import type { TransactionSql } from "postgres";

// Operator-only. Never import into a web route or select the first registered user.
export const workspace = "b623f729-256f-4ebb-9442-7f70307a19cb";
export async function firstAdmin(tx: TransactionSql, uid: string, email: string, apply = false) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uid) || !email.trim()) {
    throw Error("INVALID_INPUT");
  }
  if (apply) {
    await tx`set local lock_timeout = '4s'`;
    await tx`lock table peran.memberships in share row exclusive mode`;
    await tx`select id from peran.organizations where id=${workspace} for update`;
    await tx`select id from auth.users where id=${uid} for update`;
  }
  const [user] = await tx`select id from auth.users where id=${uid}
    and lower(email)=lower(${email.trim()}) and email_confirmed_at is not null
    and deleted_at is null and not coalesce(is_anonymous,false)
    and (banned_until is null or banned_until <= now())`;
  if (!user) throw Error("ACCOUNT_MISMATCH");
  const orgs = await tx`select id,name from peran.organizations
    where id=${workspace} or lower(btrim(name))='peran purchasing'`;
  if (!orgs.length && !apply) return "WAITING_FOR_MIGRATION";
  if (orgs.length !== 1 || orgs[0].id !== workspace || orgs[0].name !== "Peran Purchasing") {
    throw Error("WORKSPACE_MISMATCH");
  }
  const members = await tx`select user_id,role,active from peran.memberships
    where organization_id=${workspace} limit 2`;
  if (members.length === 1 && members[0].user_id === user.id &&
      members[0].role === "admin" && members[0].active) return "ALREADY_ADMIN";
  if (members.length) throw Error("WORKSPACE_NOT_EMPTY");
  if (!apply) return "READY";
  await tx`insert into peran.memberships (organization_id,user_id,role,active)
    values (${workspace},${user.id},'admin',true)`;
  return "ADMIN_CREATED";
}
