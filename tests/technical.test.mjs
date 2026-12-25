import test from "node:test";
import assert from "node:assert/strict";
import {documentLink,field,identifier} from "../src/db/technical-fields.ts";
import {publish} from "../src/db/technical.ts";

test("Technical documents accept optional HTTPS links without credentials",()=>{
  assert.equal(documentLink(""),"");
  assert.equal(documentLink(" https://test.example/doc "),"https://test.example/doc");
  for(const url of ["http://test.example","javascript:alert(1)","https://user:pass@test.example",{},null])
    assert.throws(()=>documentLink(url),/TECH_INVALID/);
});
test("A technical reference cannot be blank, overlong or malformed",()=>{
  assert.equal(field("  STD  ",3),"STD");
  for(const input of [" ","ABCD","A\0",1])assert.throws(()=>field(input,3),/TECH_INVALID/);
  assert.throws(()=>identifier("x"),/TECH_INVALID/);
});
test("Replacing an archived or inaccessible document cannot insert a new edition",async()=>{
  let statements=0;
  await assert.rejects(publish(async()=>{statements++;return [];},"org",
    {operation:"replace",id:"01234567-0000-0000-0000-000000000001"}),/TECH_CONFLICT/);
  assert.equal(statements,1);
});
