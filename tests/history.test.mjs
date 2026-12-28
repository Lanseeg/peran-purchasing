import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {categorySeries,periods,rollingSpend} from "../src/app/order-history.ts";
import {normalizeTerm,lexicon,systems,references} from "../src/app/erp-lexicon.ts";

const sample=[
  {month:"2026-03",currency:"EUR",amount:"-5.50",orders:1,lines:2},
  {month:"2025-12",currency:"EUR",amount:"40.50",orders:2,lines:3},
  {month:"2026-02",currency:"USD",amount:"110",orders:3,lines:5},
  {month:"2026-01",currency:"EUR",amount:"20",orders:1,lines:1}
];
test("Item series fills calendar gaps across years, isolates currencies and preserves returns",()=>{
  assert.deepEqual(periods(sample,"EUR","month").map(r=>[r.year,r.month,r.amount]),[
    [2025,12,40.5],[2026,1,20],[2026,2,0],[2026,3,-5.5]
  ]);
  assert.equal(periods(sample,"USD","month").length,1);
  assert.deepEqual(periods(sample,"GBP","month"),[]);
});
test("Quarterly and yearly order counts are independent from line counts",()=>{
  for(const period of ["quarter","year"]){
    const rows=periods(sample,"EUR",period);
    assert.deepEqual(rows.map(r=>[r.year,r.orders,r.lines,r.amount]),[[2025,2,3,40.5],[2026,2,3,14.5]]);
  }
});
test("Glossary search ignores case and accents and both languages have field labels",()=>{
  assert.equal(normalizeTerm("  Centre de COÛTS "),"centre de couts");
  for(const lang of ["fr","en"]){
    const labels=JSON.parse(readFileSync(new URL("../src/app/"+lang+".json",import.meta.url),"utf8"));
    for(const i of systems.keys()){
      assert.ok(references[i].length);
      for(const [,field,fr,en] of lexicon[i])assert.ok(labels["field_"+field]&&fr&&en,field);
    }
  }
});

test("Trailing spend includes empty months and waits for three periods",()=>{
  const months=periods(["2025-12","2026-02","2026-03"].map((month,i)=>({month,currency:"EUR",amount:String([60,30,-15][i]),orders:1,lines:1})),"EUR","month");
  assert.equal(rollingSpend(months,1),undefined);
  assert.equal(rollingSpend(months,2),30);
  assert.equal(rollingSpend(months,3),5);
});

test("Category curves align missing months and stack to the annual totals by currency",()=>{
  const data=sample.map((row,i)=>({...row,category:i===0?"none":"E-IC"}));
  const monthly=categorySeries(data,sample,"EUR","month");
  assert.deepEqual(monthly.map(s=>s.values),[[40.5,20,0,0],[0,0,0,-5.5]]);
  const annual=categorySeries(data,sample,"EUR","year");
  assert.deepEqual(annual.map(s=>s.values),[[40.5,20],[0,-5.5]]);
  periods(sample,"EUR","year").forEach((p,i)=>{
    assert.equal(annual.reduce((total,row)=>total+row.values[i],0),p.amount);
  });
  assert.deepEqual(categorySeries(data,sample,"USD","year")[0].values,[110]);
});
