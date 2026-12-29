import test from "node:test";
import assert from "node:assert/strict";
import {statusChoices} from "../src/imports/status-rules.ts";
import {suggestMapping} from "../src/imports/models.ts";
import {scan,interpretation} from "../src/imports/formats.ts";
import {extract,prepare} from "../src/imports/batch.ts";

const headers="NUM_CDE;LIG;DATE_CDE;SITE;CODE_FOUR;QTE_CDE;UNITE;MONTANT_HT;DATE_LIV_PREV;DATE_LIV_REELLE;QTE_RECUE;STATUT;NUM_AFFAIRE;DATE_LIV_ACCEPTEE;SLFDT".split(";");
const row=["A","1","2025-01-02","DONGES","F1","10","PCE","12,34","2025-02-05","03/02/2025","7,5","ANNULEE","A25-1","2025-02-02","2025-02-01"];
const map=suggestMapping(headers,[]);
const p={kind:"orders",map,header:1,headers,site:"*",formats:{currency:"EUR",decimal:"comma",calendar:"dmy"}};
function run(values, statuses){
  return prepare(extract([headers,values],p),{...p,formats:{...p.formats,statuses}});
}
test("Order delivery snapshots use the file date format and preserve job numbers",()=>{
  assert.equal(interpretation(scan([headers,row],1,map).dates),"choose");
  const r=run(row,statusChoices(["ANNULEE"]));
  assert.deepEqual(r.issues,[]);
  const v=r.entries[0].v;
  assert.deepEqual([v.receivedQty,v.deliveredOn,v.due,v.acceptedOn,v.statisticalOn,v.projectNo,v.deleted],
    ["7.5","2025-02-03","2025-02-05","2025-02-02","2025-02-01","A25-1","X"]);
});
test("Saved cancellation mappings override suggestions, unknown codes require review",()=>{
  const flags=statusChoices(["ANNULEE","CLOS"],[{value:"ANNULEE",deleted:false},{value:"CLOS",deleted:true}]);
  assert.equal(run(row,flags).entries[0].v.deleted,undefined);
  const values=[...row];values[11]="clos";
  assert.equal(run(values,flags).entries[0].v.deleted,"X");
  values[11]="unknown";
  assert.ok(run(values,flags).issues.some(i=>i.field==="deleted"));
});
