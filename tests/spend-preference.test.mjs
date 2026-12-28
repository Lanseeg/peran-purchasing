import test from "node:test";
import assert from "node:assert/strict";
import {readAnalysis,rememberAnalysis} from "../src/app/spend-preference.ts";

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
    assert.equal(readAnalysis("user1.org2"),"monthly");
    assert.equal(readAnalysis("user2.org1"),"monthly");
    data.set("user1.org1","invalid");
    assert.equal(readAnalysis("user1.org1"),"monthly");
    Object.defineProperty(globalThis,"localStorage",{get(){throw Error("unavailable");}});
    rememberAnalysis("user1.org1","ppv");
    assert.equal(readAnalysis("user1.org1"),"monthly");
  }finally{
    if(previous)Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
  }
});
