import test from "node:test";
import assert from "node:assert/strict";
import {readAnalysis,rememberAnalysis,readAxis,rememberAxis,spendAxes} from "../src/app/spend-preference.ts";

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

test("The four spend axes restore independently of analysis, user and organization",()=>{
  const data=new Map(),old=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
    assert.equal(readAxis("u1.org1"),"family");
    for(const axis of spendAxes){
      rememberAxis("u1.org1",axis);
      assert.equal(readAxis("u1.org1"),axis);
      assert.equal(readAxis("u1.org2"),"family");
      assert.equal(readAxis("u2.org1"),"family");
    }
    data.set("u1.org1","plants");
    assert.equal(readAxis("u1.org1"),"family");
  }finally{if(old)Object.defineProperty(globalThis,"localStorage",old);else delete globalThis.localStorage;}
});
