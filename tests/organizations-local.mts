// Executed exclusively in a disposable local PostgreSQL cluster.
// The Auth stub and fixture data are rolled back, including on failure.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postgres from "postgres";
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
    const tables = await tx`select tablename from pg_tables where schemaname='peran' and rowsecurity`;
    assert.equal(tables.length, 18);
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
    throw rollback;
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log("OK · isolation, suspension, anonymous access, roles, site codes");
} finally {
  await sql.end();
}
