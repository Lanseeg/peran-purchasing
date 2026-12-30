import test from "node:test";
import assert from "node:assert/strict";
import {readAnalysis,rememberAnalysis,readGroupings,rememberGrouping} from "../src/app/spend-preference.ts";

test("Spend restores only known analyses, isolated by user and organisation",()=>{
  const data=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
      getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)
    }});
    for(const view of ["home","abc","monthly","annual","erp","kr","compare","ppv"]){
      rememberAnalysis("user1.org1",view);
      assert.equal(readAnalysis("user1.org1"),view);
    }
    assert.equal(readAnalysis("user1.org2"),"home");
    assert.equal(readAnalysis("user2.org1"),"home");
    data.set("user1.org1","invalid");
    assert.equal(readAnalysis("user1.org1"),"home");
    Object.defineProperty(globalThis,"localStorage",{get(){throw Error("unavailable");}});
    rememberAnalysis("user1.org1","ppv");
    assert.equal(readAnalysis("user1.org1"),"home");
  }finally{
    if(previous)Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
  }
});

test("Spend keeps explicit grouping choices separate per analysis and profile",()=>{
  const data=new Map([["u.o","supplier"]]),old=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
    const defaults={home:"family",abc:"family",sites:"plants",monthly:"total",annual:"total",ppv:"total"};
    assert.deepEqual(readGroupings("u.o"),{...defaults,home:"supplier"});
    const choices={home:"item",abc:"category",sites:"supplier",monthly:"family",annual:"category",ppv:"plants"};
    for(const [view,value] of Object.entries(choices))rememberGrouping("u.o",view,value);
    assert.deepEqual(readGroupings("u.o"),choices);
    assert.deepEqual(readGroupings("v.o"),defaults);
    assert.deepEqual(readGroupings("u.p"),defaults);
    data.set("u.o.monthly","supplier");
    data.set("u.o.ppv","item");
    assert.deepEqual(readGroupings("u.o"),{...choices,monthly:"total",ppv:"total"});
    Object.defineProperty(globalThis,"localStorage",{get(){throw Error("disabled")}});
    rememberGrouping("u.o","annual","plants");
    assert.deepEqual(readGroupings("u.o"),defaults);
  }finally{if(old)Object.defineProperty(globalThis,"localStorage",old);else delete globalThis.localStorage;}
});
