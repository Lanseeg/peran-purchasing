import test from "node:test";
import assert from "node:assert/strict";
import {identify,reconcile} from "../src/imports/models.ts";
import {prepare,extract} from "../src/imports/batch.ts";
const headers=["LIFNR","NAME1","STCEG","SIRET","SIREN","PSTLZ","ORT01"];
const profile={kind:"suppliers",site:"S1",headers,map:reconcile(headers).map,header:1,formats:{decimal:"dot",calendar:"dmy"}};
function parse(siret,siren){
  return prepare(extract([headers,["00001","Test","FRTEST",siret,siren,"01000","Test"]],profile),profile);
}
test("SAP supplier master preserves leading zeroes and derives SIREN from SIRET",()=>{
  assert.equal(identify(headers),"suppliers");
  const result=parse("012 345 678 00001","");
  assert.deepEqual(result.issues,[]);
  assert.equal(result.entries[0].v.siren,"012345678");
  assert.equal(result.entries[0].v.postcode,"01000");
});
test("Invalid or conflicting domestic identifiers need review",()=>{
  assert.ok(parse("1234","").issues.length);
  assert.ok(parse("12345678900001","987654321").issues.length);
});
