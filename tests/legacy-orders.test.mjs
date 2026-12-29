import test from "node:test";
import assert from "node:assert/strict";
import {identify,suggestMapping} from "../src/imports/models.ts";
import {extract,prepare} from "../src/imports/batch.ts";

const headers="NUM_CDE;LIG;DATE_CDE;SITE;CODE_FOUR;NOM_FOUR;CODE_ART;DESIGNATION;FAMILLE;QTE_CDE;UNITE;MONTANT_HT;STATUT".split(";");
const row=["A","1","2025-01-02","DONGES","F1","Supplier","I1","Plate","Steel","1","PCE","12,34","SOLDEE"];
const p={kind:identify(headers),map:suggestMapping(headers,[]),header:1,headers,site:"*",formats:{decimal:"comma",calendar:"",currency:"EUR"}};
test("Order exports keep the site per line and exclude cancelled lines",()=>{
  assert.equal(p.kind,"orders");
  const second=[...row];second[0]="B";second[3]="TRIGNAC";second[12]="ANNULEE";
  const result=prepare(extract([headers,row,second],p),p);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.entries.map(({v})=>[v.site,v.currency,v.deleted]),[["DONGES","EUR",undefined],["TRIGNAC","EUR","X"]]);
});
test("A fixed currency requires a choice and never replaces an actual column",()=>{
  const input=extract([headers,row],p);
  assert.ok(prepare(input,{...p,formats:{decimal:"comma"}}).issues.some(i=>i.field==="currency"));
  const mapped={...p,map:[...p.map,"currency"],headers:[...headers,"DEVISE"]};
  assert.equal(prepare(extract([mapped.headers,[...row,"USD"]],mapped),mapped).entries[0].v.currency,"USD");
  assert.ok(prepare(extract([mapped.headers,[...row,""]],mapped),mapped).issues.some(i=>i.field==="currency"));
});
