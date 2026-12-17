import { sql } from "drizzle-orm";
import { connect } from "../src/db/connection.mts";

// Count objects only. Never return table names, credentials or purchases.
try {
  const { db, close } = connect();
  try {
    const [report] = await db.execute(sql`
      select
        to_regclass('auth.users') is not null as auth_users,
        to_regprocedure('auth.uid()') is not null as auth_uid,
        to_regnamespace('peran') is not null as peran_exists,
        (select count(*)::int from pg_tables where schemaname = 'peran') as peran_tables,
        (select count(*)::int from pg_tables where schemaname = 'peran' and rowsecurity) as peran_rls,
        (select count(*)::int from pg_tables where schemaname = 'public') as public_tables,
        (select count(*)::int from pg_tables where schemaname not in
          ('auth','storage','public','extensions','graphql','graphql_public','vault',
           'realtime','supabase_functions','supabase_migrations','information_schema',
           '_realtime','net','cron','pgsodium','pgsodium_masks')
           and schemaname !~ '^pg_') as other_tables
    `);
    console.log(JSON.stringify(report));
  } finally {
    await close();
  }
} catch {
  console.error("Inventaire impossible. Vérifie la connexion avec yarn db:check.");
  process.exitCode = 1;
}
