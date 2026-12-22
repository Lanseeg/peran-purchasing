import test from "node:test";
import assert from "node:assert/strict";
import {classify} from "../src/app/abc.ts";
import {prepare,extract} from "../src/imports/batch.ts";
test("Pareto boundaries, cumulative share and credits",()=>{
  const parts=[15,80,5,-12,0].map((value,index)=>({index,value,label:String(index)}));
  const result=classify(parts);
  assert.deepEqual(result.map(r=>[r.index,r.band,r.cumulative]),[[1,"A",80],[0,"B",95],[2,"C",100]]);
  assert.deepEqual(classify([]),[]);
});
const profile={kind:"orders",site:"S1",header:1,formats:{decimal:"comma",calendar:"dmy"},
 headers:["Commande","Poste","Montant","Qté","Date","Fournisseur","Unité","Devise","Note"],
 map:["order","line","amount","qty","date","vendor","unit","currency","ignore"]};
test("Order, ignored fields, identical duplicates and decimal precision",()=>{
  const line=["0002","0010","9 007 199 254 740 993,50","1","12/03/2026","0005","EA","EUR","private"];
  const input=extract([profile.headers,line,[...line.slice(0,8),"other"]],profile);
  assert.ok(!JSON.stringify(input).includes("private"));
  const batch=prepare(input,profile);
  assert.equal(batch.issues.length,0);
  assert.deepEqual(batch.duplicates,[3]);
  assert.equal(batch.entries[0].v.order,"0002");
  assert.equal(batch.entries[0].v.amount,"9007199254740993.5");
  assert.equal(batch.entries[0].v.date,"2026-03-12");
});
test("Missing amount and ambiguous decimal are blocked",()=>{
  const input=[{n:2,values:{amount:"1,200"}}];
  assert.ok(prepare(input,{...profile,formats:{decimal:"",calendar:""}}).issues.some(i=>i.field==="amount"));
});
