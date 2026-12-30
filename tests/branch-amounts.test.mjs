import test from "node:test";
import assert from "node:assert/strict";
import {branchAmounts} from "../src/app/branch-amounts.ts";
const tree=new Map([["f",{parent:null}],["c",{parent:"f"}],["s",{parent:"c"}]]);
const rows=[
 {kind:"branch",leaf:"c",source:"SAP",money:[{iso:"USD",amount:100,eur:90,budget:80}]},
 {kind:"branch",leaf:"s",source:"BRITT",money:[{iso:"EUR",amount:-10,eur:-10,budget:-10}]},
 {kind:"item",leaf:"s",source:"BRITT"}
];
test("Direct and descendant orders roll up once, net of returns and scoped by source",()=>{
  assert.deepEqual(branchAmounts(rows,tree,"","EUR")("f").amounts,[["EUR",80]]);
  assert.deepEqual(branchAmounts(rows,tree,"SAP","EUR")("c").amounts,[["EUR",90]]);
  assert.deepEqual(branchAmounts(rows,tree,"SAP","EUR")("s").amounts,[["EUR",0]]);
});
test("Incomplete ERP exports switch the entire branch to budget, then separate native currencies",()=>{
  const data=structuredClone(rows);
  data[0].money[0].eur=null;
  assert.deepEqual(branchAmounts(data,tree,"","EUR")("c"),{warning:"spIncomplete",amounts:[["EUR",70]]});
  data[0].money[0].budget=null;
  assert.deepEqual(branchAmounts(data,tree,"","EUR")("f"),{warning:"rateGap",amounts:[["USD",100],["EUR",-10]]});
});
