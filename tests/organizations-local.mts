import { saveItem, itemDirectory } from "../src/db/items.ts";
import { saveSegment, segments } from "../src/db/segments.ts";
import { partners } from "../src/db/partners.ts";
// Executed exclusively in a disposable local PostgreSQL cluster.
// The Auth stub and fixture data are rolled back, including on failure.
import { directory, editSupplier } from "../src/db/supplier-directory.ts";
import { createSupplier } from "../src/db/create-supplier.ts";
import { overview } from "../src/db/workspace.ts";
import { savePersonal } from "../src/db/personal.ts";
import { myOrganizations } from "../src/db/my-organizations.ts";
import { workspace, firstAdmin } from "../scripts/first-admin.mts";
import { checkedDemo } from "../src/db/demo-spend.ts";
import { demoReport, demoSpend } from "../src/db/demo-report.mts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { auditLine } from "../src/db/import-line.mts";
import { exposure } from "../src/db/exposure.mts";
import { mergeLine } from "../src/db/order-lines.mts";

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
    // 07B.2: shared suppliers, multiple sources and tenant boundaries.
    await tx.unsafe(readFileSync("supabase/migrations/20261217225823_peran_catalog.sql", "utf8")).simple();
    const [s1, s2] = await tx`select id from peran.sites where organization_id=${a.id}
      union all select gen_random_uuid()`;
    await tx`insert into peran.sites(id,organization_id,code,name) values (${s2.id},${a.id},'S02','A2')`;
    const [x,y,z] = await tx`insert into peran.suppliers(organization_id,code,name) values
      (${a.id},'0001','X'), (${a.id},'0002','Y'), (${b.id},'0001','Z') returning id`;
    await tx`insert into peran.supplier_sites values
      (${a.id},${x.id},${s1.id}), (${a.id},${x.id},${s2.id}), (${a.id},${y.id},${s1.id})`;
    const [f] = await tx`insert into peran.families(organization_id,name) values (${a.id},'F') returning id`;
    const [c] = await tx`insert into peran.categories(organization_id,family_id,name)
      values (${a.id},${f.id},'C') returning id`;
    const [sub] = await tx`insert into peran.subcategories(organization_id,category_id,name)
      values (${a.id},${c.id},'SC') returning id`;
    const [item] = await tx`insert into peran.items(organization_id,code,name,subcategory_id)
      values (${a.id},'0001','Item',${sub.id}) returning id`;
    await tx`insert into peran.supplier_items(organization_id,supplier_id,site_id,item_id) values
      (${a.id},${x.id},${s1.id},${item.id}), (${a.id},${y.id},${s1.id},${item.id})`;
    await assert.rejects(tx.savepoint(t => t`insert into peran.supplier_items(organization_id,supplier_id,site_id,item_id)
      values (${a.id},${y.id},${s2.id},${item.id})`), { code: "23503" });
    await assert.rejects(tx.savepoint(t => t`insert into peran.supplier_sites values
      (${a.id},${z.id},${s1.id})`), { code: "23503" });
    await assert.rejects(tx.savepoint(t => t`insert into peran.items(organization_id,code,name,subcategory_id)
      values (${b.id},'0001','Foreign',${sub.id})`), { code: "23503" });
    await assert.rejects(tx.savepoint(t => t`insert into peran.suppliers(organization_id,code,name)
      values (${a.id},'0001','Copy')`), { code: "23505" });
    await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
      values (${a.id},'P1','L',${sub.id}), (${a.id},'P2','L',${sub.id})`;
    await assert.rejects(tx.savepoint(t => t`insert into peran.classification_rules
      (organization_id,source_profile,source_label,subcategory_id)
      values (${a.id},'P1','L',${sub.id})`), { code: "23505" });
    await tx`insert into peran.supplier_contacts(organization_id,supplier_id,name) values (${a.id},${x.id},'Demo')`;
    await tx.unsafe(readFileSync("supabase/migrations/20261217232652_peran_purchase_orders.sql", "utf8")).simple();
    const [order] = await tx`insert into peran.purchase_orders
      (organization_id,source_key,order_number,supplier_id,ordered_on,currency)
      values (${a.id},'ERP:100','0045000012',${x.id},'2026-01-01','EUR') returning id`;
    const base = {
      organizationId:a.id, sourceKey:"ERP:100", orderId:order.id, lineNo:Number("00010"),
      siteId:s1.id, sourceItem:null, description:"Operation A", quantity:"100",
      orderUnit:"PC", price:{ value:"1000", per:100, unit:"PC" }, netAmount:"1000",
      isDeleted:false, sourceAsOf:"2026-01-02T00:00:00Z",
    };
    assert.equal(await mergeLine(tx, base), "applied");
    assert.equal(await mergeLine(tx, {...base,lineNo:10}), "unchanged");
    await assert.rejects(tx.savepoint(t => mergeLine(t, {...base,netAmount:"900"})), /REVIEW_REQUIRED/);
    const correction = {...base, netAmount:"1100", price:{...base.price,value:"1100"},
      sourceAsOf:"2026-01-03T00:00:00Z"};
    assert.equal(await mergeLine(tx, correction), "applied");
    assert.equal(await mergeLine(tx, base), "stale");
    await assert.rejects(tx.savepoint(t => mergeLine(t, {...base,lineNo:20,organizationId:b.id})), {code:"23503"});
    await assert.rejects(tx.savepoint(t => mergeLine(t, {...base,lineNo:20,price:{...base.price,per:0}})), {code:"23514"});
    await assert.rejects(tx.savepoint(t => mergeLine(t, {...correction,sourceItem:"X",sourceAsOf:"2026-01-04T00:00:00Z"})), /REVIEW_REQUIRED/);
    const [line] = await tx`select * from peran.purchase_order_lines`;
    assert.equal(line.item_id, null);
    assert.equal(line.description, "Operation A");
    await tx`update peran.purchase_order_lines set item_id=${item.id} where id=${line.id}`;
    const receive = (t: typeof tx, doc:string, qty:string) => t`
      insert into peran.goods_receipts (organization_id,source_key,line_id,document_year,
        document_number,document_line,posted_on,quantity,unit)
      values (${a.id},'ERP:100',${line.id},2026,${doc},1,'2026-01-10',${qty},'PC')`;
    await receive(tx,"01","30");
    await receive(tx,"02","50");
    await receive(tx,"03","20");
    await assert.rejects(tx.savepoint(t => receive(t,"03","20")), {code:"23505"});
    const spend = async () => (await tx`select coalesce(sum(net_amount),0)::int as n
      from peran.purchase_order_lines where not is_deleted`)[0].n;
    assert.equal(await spend(), 1100);
    await receive(tx,"04","-10");
    assert.equal((await tx`select sum(quantity)::int as qty from peran.goods_receipts`)[0].qty,90);
    await mergeLine(tx,{...correction,isDeleted:true,sourceAsOf:"2026-01-05T00:00:00Z"});
    assert.equal(await spend(),0);
    assert.equal((await tx`select item_id from peran.purchase_order_lines`)[0].item_id,item.id);
    console.log("OK · reimport, stale snapshot, correction, missing article, receipts, reversal, deletion");
    // 07B.4 — fictional amounts only. Existing deleted purchase line must stay excluded.
    await tx.unsafe(readFileSync("supabase/migrations/20261217234322_peran_fx.sql", "utf8")).simple();
    const [admin, viewer] = await tx`insert into auth.users values (gen_random_uuid()), (gen_random_uuid()) returning id`;
    await tx`insert into peran.memberships values
      (${a.id},${admin.id},'admin',true), (${a.id},${viewer.id},'viewer',true)`;
    for (const [currency, netAmount] of [["EUR","6000"], ["USD","3300"], ["GBP","850"]]) {
      const [po] = await tx`insert into peran.purchase_orders
        (organization_id,source_key,order_number,supplier_id,ordered_on,currency)
        values (${a.id},'ERP:100',${currency},${x.id},'2026-03-15',${currency}) returning id`;
      await mergeLine(tx, {...base,orderId:po.id,price:null,netAmount});
    }
    const scope = { organizationId:a.id,base:"EUR",from:"2026-01-01",through:"2026-12-31",
      kind:"budget" as const,asOf:"2099-01-01T00:00:00Z" };
    const identify = (user:string) => tx`select set_config('request.jwt.claim.sub', ${user}, true)`;
    const rate = (t:typeof tx, currency:string, value:string) => t`
      insert into peran.fx_rates(organization_id,base_currency,quote_currency,kind,period_start,units_per_base)
      values (${a.id},'EUR',${currency},'budget','2026-01-01',${value})`;
    await tx`set local role authenticated`;
    await identify(admin.id);
    await tx`insert into peran.fx_settings(organization_id,base_currency) values (${a.id},'EUR')`;
    await rate(tx,"USD","1.10");
    await assert.rejects(tx.savepoint(t => rate(t,"GBP","0")), {code:"23514"});
    await assert.rejects(tx.savepoint(t => rate(t,"EUR","1")), {code:"23514"});
    const missing = await exposure(tx,scope);
    assert.equal(missing.length,3);
    assert.equal(missing.find(r=>r.currency==="GBP")?.missing_periods[0],"2026-01-01");
    assert.ok(missing.every(r=>r.portfolio_total===null && r.percent===null));
    await identify(u.id);
    await assert.rejects(tx.savepoint(t => rate(t,"GBP","0.85")), {code:"42501"});
    await assert.rejects(tx.savepoint(t => t`insert into peran.fx_delegations(organization_id,user_id)
      values (${a.id},${u.id})`), {code:"42501"});
    await identify(admin.id);
    await tx`insert into peran.fx_delegations(organization_id,user_id) values
      (${a.id},${u.id}),(${a.id},${viewer.id})`;
    await identify(viewer.id);
    await assert.rejects(tx.savepoint(t => rate(t,"GBP","0.85")), {code:"42501"});
    await identify(u.id);
    await rate(tx,"GBP","0.85");
    await assert.rejects(tx.savepoint(t=>t`update peran.fx_rates set units_per_base=1`), {code:"42501"});
    const [cutoff] = await tx`select to_char(clock_timestamp() at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as stamp`;
    const scenario = await exposure(tx,{...scope,scenario:{currency:"USD",unitsPerBase:"1.20"}});
    assert.deepEqual(scenario.map(r=>Number(r.percent)),[60,10,30]);
    assert.equal(Number(scenario[2].simulated_amount),2750);
    assert.equal(Number(scenario[2].portfolio_total),10000);
    assert.equal(Number(scenario[2].simulated_total),9750);
    assert.equal(Number((await exposure(tx,scope))[0].portfolio_total),10000);
    await identify(admin.id);
    await tx`delete from peran.fx_delegations where user_id=${u.id}`;
    await identify(u.id);
    await assert.rejects(tx.savepoint(t => rate(t,"USD","1.20")), {code:"42501"});
    await identify(admin.id);
    await rate(tx,"USD","1.20");
    assert.equal(Number((await exposure(tx,scope))[0].portfolio_total),9750);
    assert.equal(Number((await exposure(tx,{...scope,asOf:cutoff.stamp}))[0].portfolio_total),10000);
    for (const kind of ["daily","monthly"] as const) {
      const start = kind==="daily" ? "2026-03-15" : "2026-03-01";
      assert.equal((await exposure(tx,{...scope,kind}))[0].portfolio_total,null);
      await tx`insert into peran.fx_rates(organization_id,base_currency,quote_currency,kind,period_start,units_per_base)
        values (${a.id},'EUR','USD',${kind},${start},1.10),(${a.id},'EUR','GBP',${kind},${start},0.85)`;
      assert.equal(Number((await exposure(tx,{...scope,kind}))[0].portfolio_total),10000);
    }
    await identify(v.id);
    assert.equal((await exposure(tx,scope)).length,0);
    await assert.rejects(tx.savepoint(t => rate(t,"USD","1.20")), {code:"42501"});
    await tx`reset role`;
    console.log("OK · FX missing rates, history, simulation, three periods, delegation and revocation");
    await tx.unsafe(readFileSync("supabase/migrations/20261218000317_peran_imports.sql", "utf8")).simple();
    const [profile] = await tx`insert into peran.import_profiles
      (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
      values (${a.id},'ERP:100','ME2N','Standard',1,'fr',1,'{"line":"Poste"}',${u.id}) returning id`;
    const createRun = async (org:string, hash:string, stamp:string) => (await tx`
      insert into peran.import_runs
        (organization_id,source_key,profile_id,file_sha256,source_as_of,created_by,row_count)
      values (${org},'ERP:100',${profile.id},${hash.repeat(64)},${stamp},${u.id},1) returning id`)[0].id;
    const finish = (t:typeof tx,id:string) => t`update peran.import_runs set status='applied',
      applied_by=${u.id}, applied_at=clock_timestamp() where id=${id}`;
    const first = {...base,lineNo:50,netAmount:"300.123456"};
    const r1 = await createRun(a.id,"a",first.sourceAsOf);
    assert.equal(await auditLine(tx,r1,2,first),"created");
    await finish(tx,r1);
    const replay = await createRun(a.id,"a",first.sourceAsOf);
    assert.equal(await auditLine(tx,replay,2,first),"unchanged");
    await assert.rejects(tx.savepoint(t=>finish(t,replay)), {code:"23505"});
    await tx`update peran.import_runs set status='rejected' where id=${replay}`;
    await tx`insert into peran.import_issues(organization_id,run_id,severity,code)
      values (${a.id},${replay},'error','FILE_ALREADY_APPLIED')`;
    const second = {...first,sourceAsOf:"2026-03-01T00:00:00Z",netAmount:"350.123456"};
    const r2 = await createRun(a.id,"b",second.sourceAsOf);
    assert.equal(await auditLine(tx,r2,3,second),"updated");
    await finish(tx,r2);
    // A conflicting final confirmation must undo the data write AND the audit entry.
    const rejected = {...second,sourceAsOf:"2026-04-01T00:00:00Z",netAmount:"999"};
    const r3 = await createRun(a.id,"b",rejected.sourceAsOf);
    await assert.rejects(tx.savepoint(async t=>{
      await auditLine(t,r3,4,rejected);
      await finish(t,r3);
    }), {code:"23505"});
    const [retained] = await tx`select net_amount::text as amount from peran.purchase_order_lines
      where order_id=${order.id} and line_no=50`;
    assert.equal(retained.amount,"350.123456");
    const [history] = await tx`select before_state->>'net_amount' as old, after_state->>'net_amount' as new
      from peran.import_changes where run_id=${r2}`;
    assert.equal(history.old,"300.123456");
    assert.equal(history.new,"350.123456");
    await assert.rejects(tx.savepoint(t=>t`insert into peran.import_issues(organization_id,run_id,severity,code)
      values (${b.id},${r2},'error','TEST')`), {code:"23503"});
    await tx`set local role authenticated`;
    await identify(viewer.id);
    assert.equal((await tx`select * from peran.import_changes`).length,0);
    await identify(u.id);
    assert.equal((await tx`select * from peran.import_changes`).length,2);
    await assert.rejects(tx.savepoint(t=>t`delete from peran.import_runs`), {code:"42501"});
    await tx`reset role`;
    console.log("OK · import replay, audit, precision, permissions");
    await tx.unsafe(readFileSync("supabase/migrations/20261218001954_peran_preferences.sql", "utf8")).simple();
    await tx`set local role authenticated`;
    await identify(u.id);
    await tx`insert into peran.user_preferences (organization_id,user_id) values (${a.id},${u.id})`;
    await tx`update peran.user_preferences set language='en', display_currency='EUR',
      chart_mode='amount', animations=false,
      layout='{"spend":{"left":10,"top":5,"width":450,"height":300,"state":"minimized"}}'`;
    const [prefs] = await tx`select * from peran.user_preferences`;
    assert.equal(prefs.layout.spend.state,"minimized");
    assert.equal(prefs.display_currency,"EUR");
    assert.equal(prefs.language,"en");
    for (const invalid of [[], {item:{}}, {item:{...prefs.layout.spend,width:0}},
      {item:{...prefs.layout.spend,data:"unexpected"}}]) {
      await assert.rejects(tx.savepoint(t=>t`update peran.user_preferences set layout=${t.json(invalid)}`), {code:"23514"});
    }
    await tx`insert into peran.favorite_suppliers values (${a.id},${u.id},${x.id})`;
    await tx`insert into peran.favorite_items values (${a.id},${u.id},${item.id})`;
    await assert.rejects(tx.savepoint(t=>t`insert into peran.favorite_items
      values (${a.id},${u.id},${item.id})`), {code:"23505"});
    await assert.rejects(tx.savepoint(t=>t`insert into peran.favorite_suppliers
      values (${a.id},${u.id},${z.id})`), {code:"23503"});
    await assert.rejects(tx.savepoint(t=>t`insert into peran.favorite_suppliers
      values (${b.id},${u.id},${z.id})`), {code:"42501"});
    await identify(admin.id);
    assert.equal((await tx`select * from peran.user_preferences`).length,0);
    assert.equal((await tx`delete from peran.favorite_items returning *`).length,0);
    assert.equal((await tx`select * from peran.favorite_suppliers`).length,0);
    await assert.rejects(tx.savepoint(t=>t`insert into peran.favorite_suppliers
      values (${a.id},${u.id},${x.id})`), {code:"42501"});
    await identify(viewer.id);
    await tx`insert into peran.favorite_items values (${a.id},${viewer.id},${item.id})`;
    assert.equal((await tx`select * from peran.favorite_items`).length,1);
    await identify(u.id);
    assert.equal((await tx`delete from peran.user_preferences returning *`).length,1);
    assert.equal((await tx`select * from peran.favorite_items`).length,1);
    assert.equal((await tx`delete from peran.favorite_suppliers returning *`).length,1);
    assert.equal((await tx`select * from peran.suppliers where id=${x.id}`).length,1);
    await tx`reset role`;
    console.log("OK · preferences, layout validation, private favorites and reset");
    const seed = readFileSync("supabase/migrations/20261218002610_peran_demo.sql", "utf8");
    for (let run = 1; run <= 2; run++) {
      await tx.unsafe(seed).simple();
      const [report] = await tx.unsafe(demoReport);
      const groups = await tx.unsafe(demoSpend);
      assert.equal(checkedDemo(groups).length, 40);
      assert.deepEqual(checkedDemo(groups).find(g => g.item === "PP-100")?.path, ["Achats indirects","Logistics","Transport"]);
      assert.throws(() => checkedDemo(groups.map((g,i) => i ? g : {...g,family:null})), /DEMO_PATH/);
      assert.throws(() => checkedDemo(groups.map((g,i) => i ? g : {...g,cents:null})), /DEMO_MISMATCH/);
      assert.throws(() => checkedDemo(groups.slice(1)), /DEMO_SIZE/);
      assert.throws(() => checkedDemo([groups[1], ...groups.slice(1)]), /DEMO_MISMATCH/);
      assert.deepEqual({...report}, {orders:80, lines:160, missing_source_codes:16, total_eur:"10620000.00"});
      console.log("OK · demo", run, JSON.stringify(report));
    }
    await tx`set local role authenticated`;
    await identify(admin.id);
    assert.equal((await tx.unsafe(demoReport))[0].lines,0);
    await tx`reset role`;
    const tables = await tx`select tablename from pg_tables where schemaname='peran' and rowsecurity`;
    assert.equal(tables.length, 25);
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claim.sub', ${u.id}, true)`;
    assert.equal((await tx`select * from peran.supplier_items`).length, 2);
    assert.equal((await tx`select * from peran.suppliers`).length, 2);
    await assert.rejects(tx.savepoint(t => t`delete from peran.items`), { code: "42501" });
    await tx`select set_config('request.jwt.claim.sub', ${v.id}, true)`;
    assert.deepEqual((await tx`select code from peran.suppliers`).map(r => r.code), ['0001']);
    for (const table of tables) {
      if (['organizations','memberships','sites','suppliers'].includes(table.tablename)) continue;
      assert.equal((await tx`select * from peran.${tx(table.tablename)}`).length, 0);
    }
    await tx`reset role`;
    console.log("OK · catalog, multi-site, multi-sourcing, rules and RLS");
    await tx`update peran.memberships set active=false where user_id=${v.id}`;
    await tx`set local role authenticated`;
    assert.equal((await tx`select * from peran.sites`).length, 0);
    await tx`reset role`;
    await tx`alter table auth.users add column email text, add column email_confirmed_at timestamptz,
      add column deleted_at timestamptz, add column banned_until timestamptz, add column is_anonymous boolean`;
    await tx.unsafe(readFileSync("supabase/migrations/20261218132200_peran_supplier_archive.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261219132425_peran_segmentation.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261219140456_peran_items.sql","utf8")).simple();
    const address = "owner@example.invalid";
    const [owner] = await tx`insert into auth.users(id,email) values(gen_random_uuid(),${address}) returning id`;
    await assert.rejects(firstAdmin(tx,owner.id,address), /ACCOUNT_MISMATCH/);
    await tx`update auth.users set email_confirmed_at=now() where id=${owner.id}`;
    assert.equal(await firstAdmin(tx,owner.id,address),"WAITING_FOR_MIGRATION");
    await tx.unsafe(readFileSync("supabase/migrations/20261218010849_peran_workspace.sql","utf8")).simple();
    await assert.rejects(firstAdmin(tx,owner.id,"wrong@example.invalid",true), /ACCOUNT_MISMATCH/);
    assert.equal(await firstAdmin(tx,owner.id,address),"READY");
    assert.equal(await firstAdmin(tx,owner.id,address,true),"ADMIN_CREATED");
    assert.equal(await firstAdmin(tx,owner.id,address,true),"ALREADY_ADMIN");
    await tx`update auth.users set email='second@example.invalid',email_confirmed_at=now() where id=${u.id}`;
    await assert.rejects(firstAdmin(tx,u.id,"second@example.invalid",true), /WORKSPACE_NOT_EMPTY/);
    await tx`set local role authenticated`;
    await identify(owner.id);
    const empty = await overview(tx,workspace);
    assert.deepEqual(empty.counts,{supplier:0,item:0,families:0,orders:0,lines:0});
    assert.equal(empty.totals.length,0);
    await assert.rejects(overview(tx,"dd08d32b-78fb-4666-a68d-5b63a633c701"),/DENIED/);
    assert.deepEqual((await tx`select id from peran.organizations`).map(r=>r.id),[workspace]);
    assert.equal((await tx`select * from peran.purchase_orders`).length,0);
    await identify(u.id);
    assert.equal((await tx`select * from peran.organizations where id=${workspace}`).length,0);
    await tx`reset role`;
    await tx`update peran.memberships set active=false where organization_id=${workspace}`;
    await assert.rejects(firstAdmin(tx,owner.id,address,true), /WORKSPACE_NOT_EMPTY/);
    assert.equal((await myOrganizations(tx,owner.id)).length,0);
    await assert.rejects(overview(tx,workspace),/DENIED/);
    await tx`reset role`;
    const visible = await myOrganizations(tx,u.id);
    const summary = await overview(tx,a.id);
    assert.equal(summary.counts.supplier,2);
    assert.deepEqual(summary.totals.map(t=>t.currency),["EUR","GBP","USD"]);
    await assert.rejects(overview(tx,b.id), /DENIED/);
    console.log("OK · workspace isolation, empty catalog and distinct currency totals");
    assert.deepEqual(visible.map(o=>[o.id,o.role]),[[a.id,"buyer"]]);
    const options = {kind:"preferences",language:"fr",theme:"dark",animations:false,chart:"amount"};
    await savePersonal(tx,a.id,options);
    await savePersonal(tx,a.id,{...options,language:"en"});
    for (const kind of ["supplier","item"]) {
      await savePersonal(tx,a.id,{kind,star:true,code:"0001"});
      await savePersonal(tx,a.id,{kind,star:true,code:"0001"});
    }
    const [mine] = await myOrganizations(tx,u.id);
    assert.deepEqual(mine.preferences,{language:"en",theme:"dark",animations:false,chart:"amount"});
    assert.deepEqual(mine.favorites.map((f:{name:string})=>f.name),["Item","X"]);
    await assert.rejects(savePersonal(tx,a.id,{...options,theme:"other"}), /INVALID/);
    await assert.rejects(savePersonal(tx,b.id,{kind:"supplier",code:"0001",star:true}), /NO_RECORD/);
    await savePersonal(tx,a.id,{kind:"supplier",star:false,code:"0001"});
    assert.equal((await myOrganizations(tx,u.id))[0].favorites.length,1);
    const [other] = await myOrganizations(tx,admin.id);
    assert.equal(other.favorites.length,0);
    assert.equal(other.preferences,null);
    console.log("OK · personal settings and favorites isolated by organization and user");
    await tx`reset role`;
    console.log("OK · active organizations only, suspended admin excluded");
    console.log("OK · first admin, account match, preview, replay, suspension and isolation");
    await tx.unsafe(readFileSync("supabase/migrations/20261218125828_peran_create_supplier.sql","utf8")).simple();
    await myOrganizations(tx,u.id);
    await createSupplier(tx,a.id,{code:" 000042 ",name:" Test Alpha "});
    await assert.rejects(createSupplier(tx,a.id,{code:"000042",name:"Test Beta"}), /DUPLICATE_SUPPLIER/);
    await assert.rejects(createSupplier(tx,a.id,{code:42,name:"Test"}), /INVALID_SUPPLIER/);
    await assert.rejects(createSupplier(tx,a.id,{code:" ",name:"Test"}), /INVALID_SUPPLIER/);
    assert.equal((await tx`select name from peran.suppliers where code='000042'`)[0].name,"Test Alpha");
    await assert.rejects(tx.savepoint(t=>createSupplier(t,b.id,{code:"000042",name:"Blocked"})),{code:"42501"});
    await myOrganizations(tx,viewer.id);
    await assert.rejects(tx.savepoint(t=>createSupplier(t,a.id,{code:"000043",name:"Blocked"})),{code:"42501"});
    await myOrganizations(tx,admin.id);
    await createSupplier(tx,a.id,{code:"000043",name:"Test Admin"});
    await assert.rejects(tx.savepoint(t=>t`delete from peran.suppliers`),{code:"42501"});
    await assert.rejects(tx.savepoint(t=>t`update peran.suppliers set code='Changed'`),{code:"42501"});
    await tx`reset role`;
    await tx`insert into peran.memberships values ('dd08d32b-78fb-4666-a68d-5b63a633c701',${admin.id},'admin',true)`;
    await myOrganizations(tx,admin.id);
    await assert.rejects(tx.savepoint(t=>createSupplier(t,"dd08d32b-78fb-4666-a68d-5b63a633c701",
      {code:"000042",name:"Demo blocked"})),{code:"42501"});
    console.log("OK · supplier creation, leading zeros, duplicate, roles, demo and isolation");
    await tx`reset role`;
    await tx`insert into peran.suppliers(organization_id,code,name)
      select ${a.id},'Z'||g,'Search '||g from generate_series(1,63) g`;
    await myOrganizations(tx,u.id);
    const page3 = await directory(tx,a.id,{query:"sEaRcH",page:3});
    assert.equal(page3.rows.length,13);
    const change = {code:"0001",revision:1,operation:"rename",name:"New name"};
    await editSupplier(tx,a.id,change);
    await assert.rejects(editSupplier(tx,a.id,change),/STALE_SUPPLIER/);
    const [renamed] = (await directory(tx,a.id,{query:"NEW NAME"})).rows;
    assert.equal(renamed.code,"0001");
    assert.ok(renamed.orders>0);
    await savePersonal(tx,a.id,{kind:"supplier",code:"0001",star:true});
    await editSupplier(tx,a.id,{code:"0001",revision:2,operation:"archive"});
    assert.equal((await directory(tx,a.id,{query:"0001"})).matches,0);
    const [archived] = (await directory(tx,a.id,{archived:true})).rows;
    assert.equal(archived.orders,renamed.orders);
    assert.deepEqual((await overview(tx,a.id)).totals,summary.totals);
    assert.equal((await myOrganizations(tx,u.id))[0].favorites.length,2);
    await assert.rejects(createSupplier(tx,a.id,{code:"0001",name:"Duplicate"}), /DUPLICATE_SUPPLIER/);
    await assert.rejects(editSupplier(tx,b.id,change),/STALE_SUPPLIER/);
    await myOrganizations(tx,viewer.id);
    await assert.rejects(editSupplier(tx,a.id,{code:"0001",revision:3,operation:"restore"}),/STALE_SUPPLIER/);
    await myOrganizations(tx,admin.id);
    await editSupplier(tx,a.id,{code:"0001",revision:3,operation:"restore"});
    assert.equal((await directory(tx,a.id,{query:"New name"})).matches,1);
    await assert.rejects(editSupplier(tx,"dd08d32b-78fb-4666-a68d-5b63a633c701",{...change,code:"000001"}),/STALE_SUPPLIER/);
    console.log("OK · supplier pages, roles, stale edits, archive, order history, favorites, restore");
    await tx`reset role`;
    await tx.unsafe(readFileSync("supabase/migrations/20261218133321_peran_supplier_locations.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261218135013_peran_directory_updates.sql","utf8")).simple();
    await myOrganizations(tx,u.id);
    const facility = {kind:"location",code:"0007",name:"Workshop"};
    const book = await partners(tx,a.id,"0001",4,facility);
    assert.equal(book.locations[0].code,"0007");
    assert.ok(book.contacts.some(c=>c.name==="Demo" && c.location===null));
    await assert.rejects(partners(tx,a.id,"0001",4,facility),/DUPLICATE_ENTRY/);
    const person = {kind:"contact",name:"Test",email:"test@example.invalid",location:book.locations[0].id};
    await assert.rejects(partners(tx,a.id,"0002",1,person),/INVALID_ENTRY/);
    await assert.rejects(tx.savepoint(t=>t`insert into peran.supplier_contacts
      (organization_id,supplier_id,name,location_id) values (${a.id},${y.id},'Test',${person.location})`),{code:"23503"});
    await partners(tx,a.id,"0001",4,person);
    await assert.rejects(partners(tx,a.id,"0001",4,person),/DUPLICATE_ENTRY/);
    await assert.rejects(partners(tx,a.id,"0001",3,person),/STALE_SUPPLIER/);
    await myOrganizations(tx,admin.id);
    const added = await partners(tx,a.id,"0001",4,{...person,location:null});
    assert.equal(added.contacts.filter(c=>c.name==="Test").length,2);
    await myOrganizations(tx,v.id);
    assert.equal((await tx`select id from peran.supplier_locations where organization_id=${a.id}`).length,0);
    await myOrganizations(tx,viewer.id);
    assert.equal((await partners(tx,a.id,"0001",4)).locations.length,1);
    const blocked = () => tx.savepoint(t=>t`insert into peran.supplier_contacts
      (organization_id,supplier_id,name) values (${a.id},${x.id},'Blocked')`);
    await assert.rejects(blocked(),{code:"42501"});
    await myOrganizations(tx,admin.id);
    await editSupplier(tx,a.id,{code:"0001",revision:4,operation:"archive"});
    await assert.rejects(blocked(),{code:"42501"});
    assert.equal((await partners(tx,a.id,"0001",5)).contacts.length,added.contacts.length);
    console.log("OK · supplier locations, contact scope, duplicates, roles, archives");
    await tx`reset role`;
    await myOrganizations(tx,admin.id);
    await editSupplier(tx,a.id,{code:"0001",revision:5,operation:"restore"});
    const update = (change:Record<string,unknown>)=>tx.savepoint(t=>partners(t,a.id,"0001",6,change));
    const loc = {kind:"location",id:person.location,revision:1,operation:"archive"};
    const existing = added.contacts.find(c=>c.location===person.location)!;
    const link = {kind:"contact",id:existing.id,revision:1,operation:"edit",name:"Updated",location:null};
    await assert.rejects(update(loc),/ACTIVE_CONTACTS/);
    await myOrganizations(tx,u.id);
    const moved = await update(link);
    assert.equal(moved.contacts.find(c=>c.id===link.id)?.location,null);
    await assert.rejects(update(link),/STALE_ENTRY/);
    await update({...link,revision:2,location:loc.id});
    await update({...link,revision:3,operation:"archive"});
    assert.ok((await update(loc)).locations[0].archived);
    const restore = {...link,revision:4,operation:"restore"};
    await assert.rejects(update(restore),/ARCHIVED_LOCATION/);
    await assert.rejects(update({...person,name:"Other"}),/ARCHIVED_LOCATION/);
    await update({...loc,revision:2,operation:"restore"});
    await update(restore);
    const changed = await update({...loc,operation:"edit",revision:3,name:"B",code:"999"});
    assert.equal(changed.locations[0].code,"0007");
    assert.equal(changed.locations[0].name,"B");
    await myOrganizations(tx,viewer.id);
    assert.equal((await tx`update peran.supplier_locations set archived=true returning id`).length,0);
    await myOrganizations(tx,v.id);
    assert.equal((await tx`update peran.supplier_contacts set archived=true where id=${link.id} returning id`).length,0);
    console.log("OK · edits, concurrent updates, reassignment, blocked archive, restore, permissions");
    await myOrganizations(tx,u.id);
    const tree = await segments(tx,a.id);
    for (const key of [f.id,c.id,sub.id]) assert.ok(tree.find(r=>r.id===key)!.items>=1);
    const root = {operation:"create",level:"family",parent:null,name:"Indirect"} as const;
    await saveSegment(tx,a.id,root);
    await assert.rejects(saveSegment(tx,a.id,{...root,name:"  INDIRECT "}),/DUPLICATE_SEGMENT/);
    const newFamily = (await segments(tx,a.id)).find(r=>r.name==="Indirect")!;
    await saveSegment(tx,a.id,{...root,level:"category",name:"C",parent:newFamily.id});
    await saveSegment(tx,a.id,{...root,level:"sub",name:"New",parent:c.id});
    await assert.rejects(saveSegment(tx,a.id,{...root,level:"sub",parent:newFamily.id}),/INVALID_SEGMENT/);
    const renameLeaf = {operation:"rename",level:"sub",parent:c.id,id:sub.id,revision:1,name:"Updated"} as const;
    await saveSegment(tx,a.id,renameLeaf);
    await assert.rejects(saveSegment(tx,a.id,renameLeaf),/STALE_SEGMENT/);
    assert.equal((await tx`select subcategory_id from peran.items where id=${item.id}`)[0].subcategory_id,sub.id);
    assert.deepEqual((await overview(tx,a.id)).totals,summary.totals);
    await myOrganizations(tx,viewer.id);
    await assert.rejects(tx.savepoint(t=>saveSegment(t,a.id,{...root,name:"Denied"})),{code:"42501"});
    await myOrganizations(tx,admin.id);
    await assert.rejects(tx.savepoint(t=>saveSegment(t,"dd08d32b-78fb-4666-a68d-5b63a633c701",
      {...root,name:"Denied"})),{code:"42501"});
    console.log("OK · segmentation, counts, duplicates, links, stale changes, roles, demo");
    await myOrganizations(tx,u.id);
    const newItem = {operation:"create",code:"000042",name:"Test %",sub:null,notes:null} as const;
    await saveItem(tx,a.id,newItem);
    await assert.rejects(saveItem(tx,a.id,newItem),/DUPLICATE_ITEM/);
    await assert.rejects(saveItem(tx,a.id,{...newItem,sub:f.id}),/INVALID_ITEM/);
    const [createdItem] = (await itemDirectory(tx,a.id,{query:"Test %",scope:"none"})).rows;
    assert.equal(createdItem.code,"000042");
    const countAt = async (id:string)=>(await segments(tx,a.id)).find(n=>n.id===id)!.items;
    const before = await countAt(f.id);
    const assign = {...createdItem,operation:"edit",sub:sub.id,notes:"Shared"} as const;
    await saveItem(tx,a.id,assign);
    assert.equal(await countAt(f.id),before+1);
    await assert.rejects(saveItem(tx,a.id,assign),/STALE_ITEM/);
    await assert.rejects(saveItem(tx,b.id,{...assign,sub:null,revision:2}),/STALE_ITEM/);
    const destination = (await segments(tx,a.id)).find(n=>n.name==="New" && n.level==="sub")!;
    await saveItem(tx,a.id,{...assign,sub:destination.id,revision:2});
    const result = await itemDirectory(tx,a.id,{scope:destination.id});
    assert.equal(result.rows[0].notes,"Shared");
    assert.equal(await countAt(destination.id),1);
    await saveItem(tx,a.id,{...assign,sub:null,revision:3});
    assert.equal(await countAt(f.id),before);
    await tx`insert into peran.items(organization_id,code,name)
      select ${a.id},'PAGE'||g,'Item' from generate_series(1,52) g`;
    assert.equal((await itemDirectory(tx,a.id,{query:"page",page:3})).rows.length,2);
    assert.deepEqual((await overview(tx,a.id)).totals,summary.totals);
    await assert.rejects(tx.savepoint(t=>t`update peran.items set code='blocked'`),{code:"42501"});
    await myOrganizations(tx,viewer.id);
    await assert.rejects(tx.savepoint(t=>saveItem(t,a.id,{...newItem,code:"Forbidden"})),{code:"42501"});
    await myOrganizations(tx,admin.id);
    await assert.rejects(tx.savepoint(t=>saveItem(t,"dd08d32b-78fb-4666-a68d-5b63a633c701",newItem)),{code:"42501"});
    console.log("OK · item creation, classification, notes, counts, pagination, stale edits, permissions");
    throw rollback;
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log("OK · isolation, suspension, anonymous access, roles, site codes");
} finally {
  await sql.end();
}
