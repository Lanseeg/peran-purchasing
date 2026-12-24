import test from "node:test";
import assert from "node:assert/strict";
import {bubbles} from "../src/app/bubbles.ts";
import {score} from "../src/app/supplier-score.ts";
import {compareSuppliers} from "../src/db/supplier-comparison.ts";

const vendor={code:"A001",name:"Brest",orders:4,amount:400,attraction:0,dependency:10,rating:0,archived:true};
const other={...vendor,code:"B002",name:"Paris",orders:1,amount:100,attraction:null,rating:null};
const rows=[vendor,other,{...vendor,code:"R",amount:-30},{...vendor,code:"Z",amount:0}];

test("Annual net amount determines area independently of the search",()=>{
  const {points,filtered}=bubbles(rows,"activity","");
  assert.equal(filtered.length,4);
  assert.deepEqual(points.map(p=>[p.x,p.y,p.diameter]),[[4,100,48],[1,100,24]]);
  assert.deepEqual(bubbles(rows,"activity"," ParIS ").points,[points[1]]);
  assert.equal(bubbles(rows,"activity","b002").points[0].row.code,"B002");
  assert.equal(bubbles(rows,"activity","none").filtered.length,0);
});
test("Missing data never becomes a zero score or zero dependency",()=>{
  const {points,filtered}=bubbles([...rows,{...vendor,dependency:null}],"relation","");
  assert.equal(filtered.length,5);
  assert.deepEqual(points.map(p=>[p.x,p.y]),[[10,0]]);
  assert.equal(points[0].row.archived,true);
  assert.deepEqual(bubbles(rows,"rating","").points.map(p=>[p.x,p.y]),[[4,0]]);
  assert.equal(score("ABCD--------"),null);
  assert.equal(score("ABCD".repeat(3)),56);
  assert.equal(score("DDDD"),0);
});
test("Invalid filters rejected before querying",async()=>{
  for(const [year,currency] of [["2025","EUR"],[-1,"EUR"],[2024.5,"USD"],[2026,"invalid"]]){
    await assert.rejects(compareSuppliers(null,"test",year,currency,false),/INVALID_ORDER/);
  }
});
