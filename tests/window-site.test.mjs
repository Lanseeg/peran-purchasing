import test from "node:test";
import assert from "node:assert/strict";
import {siteStorage,readSites,windowSite,activeSites,pruneSites} from "../src/app/session-site.ts";
import {supplierMetrics,itemInfoRecords} from "../src/db/card-metrics.ts";
import {reviewBoard} from "../src/db/supplier-review.ts";

test("Window sites persist across reloads, isolated by account, org and window",()=>{
  const storage=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{getItem:k=>storage.get(k)}});
  try{
    const options=[{id:"A"},{id:"B"}];
    storage.set(siteStorage,JSON.stringify({"u:org:spend":"A","u:org:spend:2":"B","invalid":42}));
    const saved=readSites();
    assert.equal(windowSite(options,saved,"u:org:spend").id,"A");
    assert.equal(windowSite(options,saved,"u:org:spend:2").id,"B");
    for(const key of ["u:org:item","v:org:spend","u:org2:spend","invalid"])
      assert.equal(windowSite(options,saved,key),undefined);
    assert.equal(windowSite([{id:"B"}],saved,"u:org:spend"),undefined);
    storage.set(siteStorage,"bad");
    assert.deepEqual(readSites(),{});
  }finally{if(old)Object.defineProperty(globalThis,"sessionStorage",old);else delete globalThis.sessionStorage;}
});
test("Supplier activity, review campaigns and purchasing info records use the selected site",async()=>{
  for(const run of [
    tx=>supplierMetrics(tx,"org",undefined,2026,"site"),
    tx=>reviewBoard(tx,"org",2026,"site"),
    tx=>itemInfoRecords(tx,"org","11111111-1111-1111-1111-111111111111","site")
  ]){
    const queries=[];
    const tx=(parts,...args)=>{
      const sql=parts.reduce((s,p,i)=>s+(i?args[i-1]:"")+p,"");
      queries.push(sql);
      if(sql.trim().startsWith("select")||sql.includes("with lines"))return [];
      return sql;
    };
    await run(tx);
    assert.ok(queries.some(sql=>sql.includes("l.site_id::text=site")&&sql.includes("purchase_order_lines")));
  }
});

test("Archived sites disappear from selectors and only their scoped choices are cleared",()=>{
  const sites=[{id:"A",archived:true},{id:"B",archived:false}];
  const options=activeSites(sites);
  assert.deepEqual(options,[sites[1]]);
  const choices={"u:org:spend":"A","u:org:items":"B","u:other:spend":"A"};
  assert.equal(windowSite(options,choices,"u:org:spend"),undefined);
  const next=pruneSites(choices,"u:org:",options);
  assert.deepEqual(next,{"u:org:items":"B","u:other:spend":"A"});
  assert.equal(pruneSites(next,"u:org:",options),next);
  assert.equal(windowSite(sites,next,"u:org:spend"),undefined);
});
