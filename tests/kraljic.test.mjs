import test from "node:test";
import assert from "node:assert/strict";
import {aggregate,place} from "../src/app/kraljic.ts";

const line=(item,supplier,amount,category="metal")=>({
  item,name:item,supplier,vendor:supplier,amount,category,label:category,archived:false
});
const sample=[
  line("A","X",20),line("A","Y",20),
  line("B","X",40),line("C","Z",10),
  line("D","X",5),line("D","Y",5)
];
test("four positions, cumulative threshold, ties and inclusive supplier threshold",()=>{
  const p=aggregate(sample,"item");
  assert.deepEqual(place(p,80,75,new Map()).map(x=>x.position),["leverage","strategic","bottleneck","routine"]);
  assert.equal(place(p,60,75,new Map()).filter(x=>x.impact).length,2);
  assert.equal(place(p,80,50,new Map()).filter(x=>x.risk).length,4);
  assert.equal(place(p,90,75,new Map()).filter(x=>x.impact).length,4);
});
test("one supplier, several lines and categories, historic orders retained",()=>{
  const p=aggregate([...sample,{...line("B","X",10),archived:true},line("B","X",-10)],"category");
  assert.equal(p.total,100);
  assert.equal(p.buckets[0].sources,3);
  assert.equal(p.buckets[0].concentration,65);
  assert.equal(aggregate([...sample,line("E","W",30,"other")],"item","metal").total,100);
});
test("unassigned and nonpositive amounts cannot create a fictitious position",()=>{
  const p=aggregate([line(null,"X",7),line("N","X",-3),line("Z","Y",0)],"item");
  assert.equal(p.missing,7);
  assert.equal(p.excluded,2);
  assert.deepEqual(place(p,80,75,new Map()),[]);
});
test("manual override does not mutate spend or the baseline",()=>{
  const p=aggregate(sample,"item");
  const scenario=place(p,80,75,new Map([["B",{risk:false,impact:false}]]));
  assert.equal(scenario[1].position,"routine");
  assert.equal(scenario[1].amount,40);
  assert.equal(place(p,80,75,new Map())[1].position,"strategic");
});
