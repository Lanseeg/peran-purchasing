import assert from "node:assert/strict";
import type {TransactionSql} from "postgres";
import {runBatch,type Batch} from "../src/db/batches.ts";
import {profileLibrary} from "../src/db/profile-library.ts";
import {myOrganizations} from "../src/db/my-organizations.ts";
import type {Profile,Field} from "../src/imports/models.ts";
export async function testBatches(tx:TransactionSql,org:string,user:string,viewer:string){
  const before=async()=>Number((await tx`select sum(net_amount) total from peran.purchase_order_lines where organization_id=${org} and not is_deleted`)[0].total);
  const start=await before();
  async function draft(kind:Profile["kind"],values:Partial<Record<Field,string|number>>,source="QA"){
    const map=Object.keys(values) as Field[];
    await myOrganizations(tx,user);
    const p:Profile={kind,variant:"Test",site:"QA",source,header:1,version:1,formats:{decimal:"dot",calendar:"dmy"},
      itemScope:"local",vendorScope:"local",headers:map,map};
    const profiles=await profileLibrary(tx,{id:org,role:"admin"},{action:"save",profile:p});
    await tx`reset role`;
    const profile=profiles.history.find(v=>v.source===source&&v.kind===kind)!.id;
    return {profile,choices:{},stamp:"2025-01-01T00:00:00Z",rows:[{n:2,values}]} as Batch;
  }
  const preview=async(batch:Batch)=>(await runBatch(tx,org,user,{batch})).preview!;
  const apply=async(batch:Batch)=>{
    const simulation=await preview(batch);
    assert.deepEqual(simulation.issues,[]);
    assert.ok(simulation.ready);
    return (await runBatch(tx,org,user,{batch:{...batch,confirm:simulation.signature}})).applied!;
  };
  const vendor=await draft("suppliers",{vendor:"V1",name:"Sample"});
  await assert.rejects(tx.savepoint(t=>runBatch(t,org,viewer,{batch:vendor})),/DENIED/);
  const v=await apply(vendor);
  const i=await apply(await draft("items",{item:"T1",name:"Demo part"}));
  const order=await draft("orders",{order:"001234",line:"00010",item:"T1",vendor:"V1",qty:"10",unit:"EA",amount:"125.60",currency:"EUR",date:"2024-12-01"});
  order.rows.push({...order.rows[0],n:3});
  const simulation=await preview(order);
  assert.deepEqual(simulation.duplicates,[3]);
  assert.equal(simulation.summary.totals.EUR,"125.600000");
  const conflict=structuredClone(order);conflict.rows[1]={n:3,values:{...order.rows[1].values,amount:"900"}};
  assert.equal((await preview(conflict)).issues.length,2);
  assert.equal(await before(),start);
  const o=await apply(order);
  assert.equal((await preview(order)).ready,false);
  assert.equal(await before(),start+125.6);
  const update=structuredClone(order);
  update.rows=update.rows.slice(0,1);update.rows[0].values.amount="100";
  assert.equal((await preview(update)).issues[0].reason,"stale");
  update.stamp="2025-02-01T00:00:00Z";
  const u=await apply(update);
  assert.equal(await before(),start+100);
  const book=await apply(await draft("book",{order:"001234",line:"10",unit:"EA",open:"6",due:"2025-01-30"}));
  const r=await apply(await draft("receipts",{year:"2025",receipt:"5001",position:"1",order:"001234",line:"10",unit:"EA",qty:"4",date:"2025-01-01"}));
  assert.equal(await before(),start+100);
  await assert.rejects(tx.savepoint(t=>runBatch(t,org,user,{undo:u})),/stale/);
  await assert.rejects(tx.savepoint(async t=>{
    await t`update peran.goods_receipts set quantity=6 where organization_id=${org} and source_key='QA' and document_number='5001'`;
    await runBatch(t,org,user,{undo:r});
  }),/stale/);
  const replay=structuredClone(order);
  replay.stamp="2025-03-01T00:00:00Z";
  assert.equal((await preview(replay)).ready,false);
  const v2=await apply(await draft("suppliers",{vendor:"V1",target:"QA:QA:V1"},"QB"));
  const i2=await apply(await draft("items",{item:"T1",target:"QA:QA:T1"},"QB"));
  const second=await apply(await draft("orders",order.rows[0].values,"QB"));
  assert.equal(await before(),start+225.6);
  for(const id of [second,i2,v2,r,book,u,o,i,v]) await runBatch(tx,org,user,{undo:id});
  assert.equal(await before(),start);
  console.log("OK · import, replay, duplicates, correction, receipt, open book, undo");
}
