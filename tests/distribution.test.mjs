import test from "node:test";
import assert from "node:assert/strict";
import {distribution} from "../src/app/distribution.ts";
const rows=Array.from({length:348},(_,index)=>({index,label:String(index),value:348-index}));

test("Large categories allow explicit ring and treemap views",()=>{
  for(const mode of ["split","tree"]){
    const plot=distribution(rows,mode,true,false);
    assert.equal(plot.mode,mode);
    assert.equal(plot.points.length,348);
    assert.equal(plot.points[347].index,347);
    assert.equal(distribution(rows.slice(0,1),mode,false,true).mode,mode);
  }
});
test("Area charts preserve row links and calculate shares over positive balances",()=>{
  const mixed=[0,60,-10,40].map((value,index)=>({...rows[index],value}));
  for(const mode of ["split","tree"]){
    const plot=distribution(mixed,mode,true,false);
    assert.equal(plot.excluded,2);
    assert.deepEqual(plot.points.map(r=>[r.index,r.share]),[[1,60],[3,40]]);
    assert.equal(distribution(mixed.filter(r=>r.value<=0),mode,true,false).mode,"bars");
  }
  assert.deepEqual(distribution(mixed,"bars",true,false).points,mixed);
});
