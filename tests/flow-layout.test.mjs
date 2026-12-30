import test from "node:test";
import assert from "node:assert/strict";
import {alignBranches,nearestDrop} from "../src/app/flow-layout.ts";

const box=(x,y)=>({x,y,width:300,height:100});
test("A card can cover a merge destination while its grip remains outside",()=>{
  const targets=new Map([["a",box(100,0)],["b",box(100,130)]]);
  assert.equal(nearestDrop(targets,{x:40,y:20},box(30,0)),"a");
  assert.equal(nearestDrop(targets,{x:45,y:150},box(30,130)),"b");
  assert.equal(nearestDrop(targets,{x:0,y:0},box(-150,0)),undefined);
});
test("Small pointer variations do not flicker between overlapping targets",()=>{
  const targets=new Map([["a",box(10,0)],["b",box(10,102)]]);
  assert.equal(nearestDrop(targets,{x:0,y:101},box(0,53),"a"),"a");
  assert.equal(nearestDrop(targets,{x:30,y:105},box(0,53),"a"),"b");
});
test("Realignment accounts for expanded nodes and keeps sibling branches apart",()=>{
  const result=alignBranches([{id:"a",parent:null},{id:"b",parent:"a"},{id:"c",parent:"a"},{id:"d",parent:null}],new Map([["b",400]]));
  assert.ok(result.get("b").x>result.get("a").x);
  assert.ok(result.get("b").y+400<result.get("c").y);
  assert.ok(result.get("c").y+104<result.get("d").y);
});
