// Executed exclusively in a disposable local PostgreSQL cluster.
// The Auth stub and fixture data are rolled back, including on failure.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres({
  host: "127.0.0.1", port: 57127, database: "postgres", user: "localuser",
  ssl: false, max: 1, prepare: false,
});
const rollback = new Error("expected rollback");
try {
  await sql.begin(async tx => {
    await tx.unsafe(`
      create role authenticated nologin;
      create role anon nologin;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
    `).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261217220427_peran_organisations.sql", "utf8")).simple();
    const [a, b] = await tx`insert into peran.organizations(name) values ('A'), ('B') returning id`;
    const [u, v] = await tx`insert into auth.users values (gen_random_uuid()), (gen_random_uuid()) returning id`;
    await tx`insert into peran.sites(organization_id, code, name) values
          (${a.id}, 'S01', 'A'), (${b.id}, 'S01', 'B')`;
    await tx`insert into peran.memberships values
          (${a.id}, ${u.id}, 'buyer', true), (${b.id}, ${u.id}, 'viewer', false),
          (${b.id}, ${v.id}, 'admin', true)`;
    await assert.rejects(tx.savepoint(t => t`insert into peran.sites(organization_id,code,name)
      values (${a.id},'S01','duplicate')`), { code: "23505" });
    await tx`set local role anon`;
    await assert.rejects(tx.savepoint(t => t`select * from peran.sites`), { code: "42501" });
    await tx`reset role`;
    await tx`set local role authenticated`;
    assert.equal((await tx`select * from peran.sites`).length, 0);
    for (const [user, org] of [[u, a], [v, b]]) {
      await tx`select set_config('request.jwt.claim.sub', ${user.id}, true)`;
      assert.deepEqual((await tx`select id from peran.organizations`).map(r => r.id), [org.id]);
      assert.deepEqual((await tx`select organization_id from peran.sites`).map(r => r.organization_id), [org.id]);
      assert.deepEqual((await tx`select user_id from peran.memberships`).map(r => r.user_id), [user.id]);
      await assert.rejects(tx.savepoint(t => t`update peran.memberships set role='admin'`), { code: "42501" });
    }
    await tx`reset role`;
    await tx`update peran.memberships set active=false where user_id=${v.id}`;
    await tx`set local role authenticated`;
    assert.equal((await tx`select * from peran.sites`).length, 0);
    throw rollback;
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log("OK · isolation, suspension, anonymous access, roles, site codes");
} finally {
  await sql.end();
}
