import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fieldGroups,fieldGroup} from "../src/imports/field-groups.ts";
import {fields,suggest,duplicates} from "../src/imports/models.ts";
import {prepare} from "../src/imports/batch.ts";

test("Every mapping belongs to one tab and has bilingual guidance",()=>{
  assert.deepEqual(Object.values(fieldGroups).flat().sort(),Object.keys(fields).sort());
  for(const lang of ["fr","en"]){
    const labels=JSON.parse(readFileSync(new URL("../src/app/"+lang+".json",import.meta.url)));
    for(const k of Object.keys(fields))assert.ok(labels["field_"+k]&&labels["help_"+k],k);
  }
  assert.equal(fieldGroup(suggest("PU_HT")),"money");
  assert.equal(suggest("PU HT"),"unitPrice");
  assert.equal(suggest("REMISE_PCT"),"discount");
  assert.ok(duplicates(["unitPrice","price"]));
  assert.ok(duplicates(["unitPrice","per"]));
});
test("A unit price and a percentage produce one net price without re-discounting the total",()=>{
  const values={order:"1",line:"1",vendor:"A",date:"2026-01-01",unit:"PCE",qty:"2",currency:"EUR",amount:"419,22",unitPrice:"220,64",discount:"5"};
  const read=discount=>prepare([{n:2,values:{...values,discount}}],{kind:"orders",site:"A",header:1,map:Object.keys(values),formats:{decimal:"comma"}});
  const result=read("5");
  assert.deepEqual(result.issues,[]);
  const v=result.entries[0].v;
  assert.equal(v.price,"209.608");
  assert.equal(v.per,"1");
  assert.equal(v.amount,"419.22");
  assert.equal(read("").entries[0].v.price,"220.64");
  assert.equal(read("100").entries[0].v.price,"0");
  assert.ok(read("101").issues.some(i=>i.field==="discount"));
});
