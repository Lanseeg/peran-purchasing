import {testCards} from "./cards.mts";
import {technical} from "../src/db/technical.ts";
import {testAdministration} from "./administration.mts";
import {breakdown} from "../src/db/erp-breakdown.ts";
import {testBatches} from "./batches.mts";
import {profileLibrary} from "../src/db/profile-library.ts";
import { itemMatch } from "../src/db/item-match.ts";
import { purchasing } from "../src/db/purchasing.ts";
import { orderBook } from "../src/db/order-book.ts";
import { sourcing } from "../src/db/sourcing.ts";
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
    await tx.unsafe(readFileSync("supabase/migrations/20261217234322_peran_fx.sql", "utf8")).simple();
    // Receipt tests run before the demo seed. Apply its department assignments after seeding.
    const [ddl,assignments] = readFileSync("supabase/migrations/20261220122901_peran_departments.sql","utf8").split("-- Demo assignments");
    await tx.unsafe(ddl).simple();
    // Provide the table for early receipt tests before the archive policies exist.
    const termsSql = readFileSync("supabase/migrations/20261219141643_peran_sourcing.sql","utf8");
    const termsPolicies = termsSql.indexOf("alter table peran.sourcing_terms");
    assert.ok(termsPolicies>0);
    await tx.unsafe(termsSql.slice(0,termsPolicies)).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261218000317_peran_imports.sql", "utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261222121749_peran_import_journal.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261223183553_peran_me80fn.sql","utf8")).simple();
    const balance = (delivery:"open"|"partial"|"review"|"excess"|"complete"|"none")=>
      orderBook(tx,{organization:a.id},{delivery});
    assert.equal(Number((await balance("none")).rows[0].remaining),100);
    await receive(tx,"01","30");
    await receive(tx,"02","50");
    await receive(tx,"03","20");
    await assert.rejects(tx.savepoint(t => receive(t,"03","20")), {code:"23505"});
    const spend = async () => (await tx`select coalesce(sum(net_amount),0)::int as n
      from peran.purchase_order_lines where not is_deleted`)[0].n;
    assert.equal(await spend(), 1100);
    assert.equal((await balance("complete")).lines,1);
    assert.equal((await balance("open")).lines,0);
    await receive(tx,"04","-10");
    const partialReceipt = await orderBook(tx,{organization:a.id});
    assert.equal(partialReceipt.lines,1);
    assert.equal(partialReceipt.canConvert,false);
    assert.equal(partialReceipt.departments[0].code,"");
    assert.equal(Number(partialReceipt.values[0].outstanding),110);
    assert.equal((await balance("partial")).lines,1);
    assert.equal(Number((await balance("open")).quantities[0].remaining),10);
    await receive(tx,"05","15.25");
    assert.equal(Number((await balance("excess")).values[0].outstanding),0);
    assert.equal(Number((await balance("excess")).rows[0].excess),5.25);
    assert.equal((await balance("open")).lines,0);
    await receive(tx,"06","-15.25");
    await receive(tx,"07","-91");
    assert.equal((await balance("review")).values[0].fulfilled,null);
    assert.equal((await balance("review")).rows[0].remaining,null);
    await receive(tx,"08","91");
    await receive(tx,"09","1");
    await tx`update peran.goods_receipts set unit='KG' where line_id=${line.id} and document_number='09'`;
    assert.equal((await balance("review")).quantities[0].received,null);
    await tx`delete from peran.goods_receipts where line_id=${line.id} and document_number='09'`;
    console.log("OK · no receipt, complete, reversal, partial, excess, negative and mixed units");
    assert.equal(partialReceipt.rows[0].receipts[0].qty,"90.000000");
    assert.equal(partialReceipt.totals[0].amount,"1100.000000");
    assert.equal((await tx`select sum(quantity)::int as qty from peran.goods_receipts`)[0].qty,90);
    await mergeLine(tx,{...correction,isDeleted:true,sourceAsOf:"2026-01-05T00:00:00Z"});
    assert.equal(await spend(),0);
    assert.equal((await tx`select item_id from peran.purchase_order_lines`)[0].item_id,item.id);
    console.log("OK · reimport, stale snapshot, correction, missing article, receipts, reversal, deletion");
    // 07B.4 — fictional amounts only. Existing deleted purchase line must stay excluded.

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
    const noGbp = await purchasing(tx,{organization:a.id});
    assert.equal(noGbp.totals.length,3);
    assert.ok(noGbp.totals.every(row=>row.fallback));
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
    await tx.unsafe(assignments).simple();
    await tx`set local role authenticated`;
    await identify(admin.id);
    assert.equal((await tx.unsafe(demoReport))[0].lines,0);
    await tx`reset role`;
    const tables = await tx`select tablename from pg_tables where schemaname='peran' and rowsecurity`;
    assert.equal(tables.length, 28);
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claim.sub', ${u.id}, true)`;
    assert.equal((await tx`select * from peran.supplier_items`).length, 2);
    assert.equal((await tx`select * from peran.suppliers`).length, 2);
    await assert.rejects(tx.savepoint(t => t`delete from peran.items`), { code: "42501" });
    await tx`select set_config('request.jwt.claim.sub', ${v.id}, true)`;
    assert.deepEqual((await tx`select code from peran.suppliers`).map(r => r.code), ['0001']);
    for (const table of tables) {
      if(["import_journal","erp_links"].includes(table.tablename)){
        await assert.rejects(tx.savepoint(t=>t`select * from peran.${t(table.tablename)}`),{code:"42501"});
        continue;
      }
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
    assert.deepEqual(mine.preferences,{currency:"EUR",language:"en",theme:"dark",animations:false,chart:"amount"});
    await savePersonal(tx,a.id,{...options,currency:"GBP"});
    assert.equal((await myOrganizations(tx,u.id))[0].preferences.currency,"GBP");
    await assert.rejects(savePersonal(tx,a.id,{...options,currency:"bad"}),/INVALID/);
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
    await tx.unsafe(readFileSync("supabase/migrations/20261225152900_peran_supplier_locations.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261225180000_peran_site_accounting.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261226100000_peran_supplier_channels.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261226120000_peran_additional_phones.sql","utf8")).simple();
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
    await tx`reset role`;
    await tx.unsafe(termsSql.slice(termsPolicies)).simple();
    await myOrganizations(tx,admin.id);
    const source = (change?:Record<string,unknown>,role="buyer")=>
      sourcing(tx,a.id,role,{side:"item",code:"000042",change});
    const newSite = {action:"site",site:"test",name:"Site A"};
    await source(newSite,"admin");
    await assert.rejects(source(newSite,"admin"),/SITE_EXISTS/);
    await myOrganizations(tx,u.id);
    await assert.rejects(source(newSite),/DENIED/);
    const terms = {action:"terms",supplier:"0001",site:"TEST",version:0,existing:false,
      price:"12,50",unit:"kg",currency:"EUR",moq:"100",multiple:"25",days:"30",incoterm:"DAP",
      reference:"000-X",qualification:"approved",preferred:true};
    await assert.rejects(source({...terms,price:"-1"}),/INVALID_SOURCE/);
    await assert.rejects(source({...terms,qualification:"blocked"}),/INVALID_SOURCE/);
    await assert.rejects(source({...terms,until:"2029-02-29"}),/INVALID_SOURCE/);
    await source(terms);
    await assert.rejects(source(terms),/STALE_SOURCE/);
    const revision = {...terms,existing:true,version:1,price:"13.250001"};
    await source(revision);
    await assert.rejects(source(revision),/STALE_SOURCE/);
    await source({...terms,supplier:"0002",currency:"USD",preferred:false});
    const sources = await source({...terms,site:"S02"});
    assert.equal(sources.links.length,3);
    const rateHistory = sources.links.find(l=>l.code==="0001" && l.site==="TEST")!.history;
    assert.deepEqual(rateHistory.map(h=>h.price),["13.250001","12.500000"]);
    assert.equal(rateHistory[0].moq,"100.000000");
    assert.deepEqual((await overview(tx,a.id)).totals,summary.totals);
    await assert.rejects(tx.savepoint(t=>t`update peran.sourcing_terms set price=0`),{code:"42501"});
    await assert.rejects(tx.savepoint(t=>t`delete from peran.sourcing_terms`),{code:"42501"});
    await myOrganizations(tx,viewer.id);
    await assert.rejects(source(terms,"viewer"),/DENIED/);
    assert.ok((await sourcing(tx,a.id,"viewer",{side:"supplier",code:"0001"})).links.some(l=>l.code==="000042"));
    await assert.rejects(tx.savepoint(t=>t`insert into peran.sites(organization_id,code,name)
      values(${a.id},'BAD','Denied')`),{code:"42501"});
    await tx`reset role`;
    // Isolate historical orders from the rest of the fixtures.
    const done = Error("price checks complete");
    await assert.rejects(tx.savepoint(async t=>{
      const [link] = await t`select * from peran.sourcing_terms where organization_id=${a.id}
        and version=2`;
      await t`update peran.sourcing_terms set recorded_at=case version when 1 then date '2025-01-01'
        else date '2026-01-01' end,valid_until=case when version=2 then date '2026-01-31' end
        where organization_id=${a.id} and site_id=${link.site_id} and item_id=${link.item_id}
        and supplier_id=${link.supplier_id}`;
      const [po] = await t`insert into peran.purchase_orders
        (organization_id,source_key,order_number,supplier_id,ordered_on,currency)
        values (${a.id},'PRICE','PPVTEST',${link.supplier_id},'2025-09-01','EUR') returning id`;
      await t`insert into peran.purchase_order_lines(organization_id,source_key,order_id,line_no,site_id,
        item_id,quantity,order_unit,net_price,price_unit,price_uom,net_amount,source_as_of)
        values (${a.id},'PRICE',${po.id},10,${link.site_id},${link.item_id},200,'KG',1300,100,'KG',2600,now())`;
      const get = async ()=>(await orderBook(t,{organization:a.id},{query:"PPVTEST"})).rows[0];
      assert.equal((await get()).impact,"100.00");
      assert.equal((await get()).percent,"4.00");
      await t`update peran.purchase_orders set ordered_on='2026-01-31' where id=${po.id}`;
      assert.equal((await get()).impact,"-50.00");
      await t`update peran.purchase_orders set currency='USD' where id=${po.id}`;
      assert.equal((await get()).reason,"currency");
      await t`update peran.purchase_orders set currency='EUR',ordered_on='2026-02-01' where id=${po.id}`;
      assert.equal((await get()).reason,"expired");
      await t`update peran.purchase_orders set ordered_on='2026-01-20' where id=${po.id}`;
      await t`update peran.purchase_order_lines set order_unit='EA' where order_id=${po.id}`;
      assert.equal((await get()).reason,"unit");
      throw done;
    }),done);
    await myOrganizations(tx,v.id);
    assert.equal((await tx`select * from peran.sourcing_terms where organization_id=${a.id}`).length,0);
    await tx`reset role`;
    await tx.unsafe(readFileSync("supabase/migrations/20261220124625_peran_item_matching.sql","utf8")).simple();
    const matched = Error("end matching fixtures");
    await assert.rejects(tx.savepoint(async t=>{
      for (const [lineNo,description] of [[101,"OP 0001"],[102,"op   0001"],[103,"OP 00012"],[104,"OP 0001 000042"]] as const)
        await mergeLine(t,{...base,lineNo,description});
      const ids = await t`select id from peran.purchase_order_lines where order_id=${order.id} and line_no>=101 order by line_no`;
      const first = ids[0].id;
      const scope = {organization:a.id,role:"buyer"};
      await myOrganizations(t,viewer.id);
      const get = async (n:number)=>(await itemMatch(t,scope,{line:ids[n].id})).preview!;
      const preview = await get(0);
      assert.deepEqual(preview.candidates.map(c=>c.code),["0001"]);
      assert.equal((await get(2)).candidates.length,0);
      assert.equal((await get(3)).candidates.length,2);
      const decision = {line:first,code:"0001",remember:true,preview};
      await assert.rejects(t.savepoint(q=>itemMatch(q,scope,decision)),/DENIED/);
      await myOrganizations(t,admin.id);
      await assert.rejects(t.savepoint(q=>itemMatch(q,scope,{...decision,preview:{...preview,text:"different"}})),/STALE_MATCH/);
      await itemMatch(t,scope,decision);
      await assert.rejects(t.savepoint(q=>itemMatch(q,scope,decision)),/STALE_MATCH/);
      assert.equal((await get(0)).linked,"0001");
      assert.equal((await get(1)).candidates[0].remembered,true);
      assert.equal((await get(1)).linked,null);
      await myOrganizations(t,v.id);
      assert.equal((await t`select * from peran.item_matches`).length,0);
      throw matched;
    }),matched);
    console.log("OK · item suggestions, ambiguous codes, reuse, isolation and stale writes");
    console.log("OK · multi-site, multi-sourcing, exact decimal history, stale rates, roles, isolation");
    await myOrganizations(tx,viewer.id);
    {
      const spend = await purchasing(tx,{organization:a.id});
      assert.equal(spend.totals[0].amount,"10100.123456");
      const sourcesOnly = await purchasing(tx,{organization:a.id},{focus:{kind:"item",code:"000042"}});
      assert.equal(sourcesOnly.linked.length,2);
      assert.equal(sourcesOnly.totals.length,0);
      const vendorReport = await purchasing(tx,{organization:a.id},{focus:{kind:"supplier",code:"0001"}});
      assert.equal(vendorReport.totals[0].orders,summary.counts.orders);
      assert.ok(vendorReport.linked.some(r=>r.code==="000042"));
      const own = await orderBook(tx,{organization:a.id});
      assert.deepEqual(own.totals.map(({currency,amount})=>({currency,amount})),[...summary.totals]);
      assert.equal(own.lines,summary.counts.lines);
      assert.equal(own.orders,summary.counts.orders);
      assert.equal((await orderBook(tx,{organization:b.id})).lines,0);
      assert.deepEqual((await orderBook(tx,{organization:a.id},{query:"0045000012"})).rows.map(r=>r.line),[50]);
      await tx`reset role`;
      const report = await purchasing(tx,{demo:true});
      assert.equal(Number(report.totals[0].amount),10620000);
      assert.equal(report.totals[0].orders,80);
      assert.equal(report.rows.length,5);
      assert.equal(Number((await purchasing(tx,{demo:true},{},"USD")).totals[0].amount),11682000);
      const category = report.rows.find(r=>r.name==="Logistics")!.id;
      const branch = await purchasing(tx,{demo:true},{category});
      const leaves = await purchasing(tx,{demo:true},{category,sub:branch.rows[0].id});
      assert.ok(leaves.rows.some(x=>x.code==="PP-100"));
      const focus = {kind:"item",code:"PP-100"} as const;
      const detail = await purchasing(tx,{demo:true},{focus});
      assert.equal(detail.totals[0].orders,16);
      assert.equal((await orderBook(tx,{demo:true},{},focus)).lines,16);
      const sample = await orderBook(tx,{demo:true});
      const scenario = (filter:Partial<import("../src/db/order-book.ts").OrderFilter>={}) =>
        orderBook(tx,{demo:true},{scenario:true,...filter});
      const field = await scenario();
      assert.deepEqual(field.totals,sample.totals);
      const ppv = field.values.find(v=>v.converted)!;
      assert.deepEqual([ppv.checked,ppv.above,ppv.below,ppv.delta],[10,"37856.00","-11648.00","26208.00"]);
      assert.equal((await scenario({priceCheck:"above"})).lines,2);
      assert.equal((await scenario({priceCheck:"below"})).lines,1);
      assert.equal((await scenario({priceCheck:"unknown"})).lines,150);
      assert.equal((await scenario({priceCheck:"equal"})).lines,7);
      assert.equal((await scenario({priceCheck:"variance",delivery:"partial"})).lines,2);
      const partial = await scenario({delivery:"partial"});
      const money = partial.values.find(v=>v.converted)!;
      assert.deepEqual([money.currency,money.amount,money.fulfilled,money.outstanding],
        ["EUR","362880.00","210560.00","152320.00"]);
      assert.deepEqual(partial.values.filter(v=>!v.converted).map(v=>v.outstanding),["85120.00","30464.00","32032.00"]);
      assert.equal((await scenario({department:"U3",delivery:"partial"})).lines,2);
      assert.equal((await scenario({department:"Q1",delivery:"partial"})).rows[0].code,"PP-121");
      assert.equal((await scenario({department:""})).lines,0);
      assert.equal(field.departments.length,3);
      assert.equal(field.departments.reduce((n,d)=>n+Number(d.values.find(v=>v.converted)?.amount),0),10620000);
      console.log("OK · departments and open commitments");
      assert.equal((await scenario({delivery:"open"})).lines,5);
      assert.equal((await scenario({delivery:"partial"})).lines,3);
      assert.equal((await scenario({delivery:"excess"})).lines,1);
      assert.equal((await scenario({delivery:"complete"})).lines,154);
      assert.equal((await scenario({alert:"variance"})).lines,3);
      assert.equal((await scenario({alert:"late"})).lines,3);
      assert.equal((await scenario({alert:"late",status:"missing"})).rows[0].code,"PP-121");
      assert.equal((await scenario({alert:"late",year:"2025"})).lines,0);
      const scenarioOrder = await scenario({order:{source:"DEMO:100",number:"4520260014"}});
      assert.equal(scenarioOrder.lines,2);
      assert.deepEqual(scenarioOrder.rows[0].receipts,[]);
      assert.equal(Number(scenarioOrder.rows[1].receipts[0].qty),Number(scenarioOrder.rows[1].qty)/2);
      assert.ok(Number(scenarioOrder.rows[0].variance)>0);
      assert.deepEqual(await orderBook(tx,{organization:a.id},{scenario:true,alert:"late"}),own);
      assert.equal(sample.lines,160);
      assert.equal(sample.orders,80);
      assert.equal(sample.pages,8);
      assert.equal((await orderBook(tx,{demo:true},{delivery:"complete"})).lines,160);
      assert.equal((await orderBook(tx,{demo:true},{delivery:"open"})).lines,0);
      assert.equal(Number(sample.quantities[0].remaining),0);
      assert.equal(sample.rows.length,20);
      const missing = await orderBook(tx,{demo:true},{status:"missing"});
      const rehearsal = await itemMatch(tx,{demo:true},{line:missing.rows[0].id});
      assert.equal(rehearsal.preview!.candidates[0].code,"PP-121");
      assert.equal(rehearsal.preview!.writable,false);
      assert.equal(missing.lines,16);
      assert.ok(missing.rows.every(r=>!r.raw && r.code==="PP-121"));
      assert.equal((await orderBook(tx,{demo:true},{status:"unlinked"})).lines,0);
      assert.equal((await orderBook(tx,{demo:true},{year:"2026",query:"tournage"})).lines,4);
      const picked = missing.rows[0];
      const full = await orderBook(tx,{demo:true},{order:{source:picked.source,number:picked.number}});
      assert.equal(full.lines,2);
      assert.equal(full.rows[0].receipts[0].qty,full.rows[0].qty);
      const last = await orderBook(tx,{demo:true},{page:99});
      assert.equal(last.filter.page,8);
      assert.ok(!last.rows.some(r=>sample.rows.some(s=>s.id===r.id)));
      console.log("OK · order book, isolation, source gaps, currencies, active lines and pagination");
    }
    await tx`reset role`;
    await tx.unsafe(readFileSync("supabase/migrations/20261222105937_peran_profile_library.sql","utf8")).simple();
    await myOrganizations(tx,admin.id);
    {
    const profile:import("../src/imports/models.ts").Profile={site:"B2",source:"SAP:100",variant:"ME80FN",kind:"orders",
      header:1,headers:["EBELN","EBELP"],map:["order","line"],itemScope:"",vendorScope:"",
      formats:{decimal:"comma",calendar:"dmy"},version:1};
    const owner={id:a.id,role:"admin"};
    const write={action:"save" as const,profile};
    assert.equal((await profileLibrary(tx,owner,write)).history.length,1);
    await assert.rejects(tx.savepoint(t=>profileLibrary(t,owner,write)),/PROFILE_CONFLICT/);
    await assert.rejects(tx.savepoint(t=>profileLibrary(t,owner,{...write,profile:{...profile,map:["line","line"]}})),/INVALID_ENTRY/);
    await profileLibrary(tx,owner,{...write,profile:{...profile,site:"U3"}});
    await profileLibrary(tx,owner,{...write,profile:{...profile,header:2,version:2}});
    assert.equal((await profileLibrary(tx,owner,{action:"archive",profile:{...profile,version:3}})).history[0].archived,true);
    const restored=await profileLibrary(tx,owner,{action:"restore",profile:{...profile,version:4}});
    assert.equal(restored.history[0].header,2);
    assert.equal(restored.history[0].archived,false);
    assert.equal(restored.history.length,5);
    await myOrganizations(tx,viewer.id);
    assert.equal((await profileLibrary(tx,{...owner,role:"viewer"})).history.length,0);
    await assert.rejects(tx.savepoint(t=>profileLibrary(t,owner,{...write,profile:{...profile,site:"BAD"}})),{code:"42501"});
    await myOrganizations(tx,v.id);
    assert.equal((await profileLibrary(tx,owner)).history.length,0);
    console.log("OK · profile versions, sites, conflict, archive, recovery and RLS");
    }
    await tx`reset role`;
    await tx.unsafe(readFileSync("supabase/migrations/20261222231639_peran_supplier_insights.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261223234034_peran_spend_rules.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261225090000_peran_technical_documents.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261225091000_peran_technical_qualifications.sql","utf8")).simple();
    await tx.unsafe(readFileSync("supabase/migrations/20261225153000_peran_supplier_cards.sql","utf8")).simple();
    {
      await myOrganizations(tx,admin.id);
      const input={operation:"create",kind:"customer",code:"ST-24",issuer:"Test",edition:"A",title:"Test",scope:"",link:""};
      const {documents:[doc],suppliers}=await technical(tx,a.id,input);
      const replace={...input,operation:"replace",id:doc.id};
      await assert.rejects(tx.savepoint(t=>technical(t,a.id,replace)),{code:"23505"});
      assert.equal((await technical(tx,a.id)).documents[0].archived,false);
      const q={operation:"qualify",supplier:suppliers.find(s=>!s.archived)!.id,document:doc.id,kind:"material",
        scope:"7075",decision:"approved",evidence:"CERT",notes:"",starts:"2026-03-01",expires:"2027-03-01"};
      const {records:[first]}=await technical(tx,a.id,q);
      const renewal={...q,decision:"blocked",previous:first.id};
      assert.equal((await technical(tx,a.id,renewal)).records.length,2);
      await assert.rejects(tx.savepoint(t=>technical(t,a.id,renewal)),{code:"23505"});
      await technical(tx,a.id,{...replace,edition:"B"});
      await assert.rejects(tx.savepoint(t=>technical(t,a.id,{...q,scope:"2024"})),/TECH_CONFLICT/);
      await identify(viewer.id);
      assert.equal((await technical(tx,a.id)).documents.length,2);
      await assert.rejects(tx.savepoint(t=>technical(t,a.id,{...input,code:"Viewer"})),{code:"42501"});
      await identify(v.id);
      assert.equal((await technical(tx,a.id)).records.length,0);
      assert.equal((await technical(tx,a.id)).documents.length,0);
      await tx`reset role`;
    }
    await testBatches(tx,a.id,admin.id,viewer.id);
    await myOrganizations(tx,admin.id);
    {
      const row=(await itemDirectory(tx,a.id,{query:"000042"})).rows[0];
      await saveItem(tx,a.id,{...row,operation:"archive"});
      assert.equal((await itemDirectory(tx,a.id,{query:"000042"})).matches,0);
      const old=(await itemDirectory(tx,a.id,{query:"000042",archived:true})).rows[0];
      await saveItem(tx,a.id,{...old,operation:"restore"});
      const family=(await segments(tx,a.id)).find(n=>n.id===f.id)!;
      await saveSegment(tx,a.id,{...family,operation:"archive"});
      const inactive=(await segments(tx,a.id)).find(n=>n.id===f.id)!;
      assert.equal(inactive.archived,true);
      await saveSegment(tx,a.id,{...inactive,operation:"restore"});
      await myOrganizations(tx,viewer.id);
      assert.equal((await tx`update peran.items set archived=true where id=${row.id} returning id`).length,0);
      await myOrganizations(tx,admin.id);
      assert.equal((await breakdown(tx,a.id,"company",null)).rows.length>0,true);
      console.log("OK · reversible soft archives, viewer rejection and ERP groups");
    }
    await tx`reset role`;
    await testAdministration(tx,a.id,admin.id);
    await tx`reset role`;
    await testCards(tx,admin.id);
    throw rollback;
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log("OK · isolation, suspension, anonymous access, roles, site codes");
} finally {
  await sql.end();
}
