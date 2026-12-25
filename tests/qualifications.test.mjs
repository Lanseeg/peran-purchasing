import test from "node:test";
import assert from "node:assert/strict";
import {status,histories} from "../src/app/qualification-status.ts";
import {evidenceFields} from "../src/db/qualifications.ts";

const record={supplier:"a",document:"d",kind:"material",scope:"7075",decision:"approved",
  starts:"2026-03-01",expires:"2026-04-01",evidence:"CERT",notes:"",revision:1};
test("Qualification dates are inclusive, and 30 days triggers the reminder",()=>{
  assert.equal(status(record,"2026-02-28",false),"future");
  assert.equal(status(record,"2026-03-01",false),"approved");
  assert.equal(status(record,"2026-03-02",false),"soon");
  assert.equal(status(record,"2026-04-01",false),"soon");
  assert.equal(status(record,"2026-04-02",false),"expired");
  assert.equal(status({...record,expires:null},"2028-01-01",false),"approved");
});
test("Archiving either parent invalidates a current approval",()=>{
  assert.equal(status(record,"2026-03-01",true),"review");
  assert.equal(status({...record,decision:"blocked"},"2026-03-01",false),"blocked");
  assert.equal(status({...record,decision:"pending"},"2026-03-01",false),"pending");
});
test("Approval requires evidence, a valid start and consistent calendar dates",()=>{
  assert.equal(evidenceFields({...record,expires:""}).expires,null);
  for(const patch of [{evidence:" "},{starts:""},{starts:"2026-02-29"},{expires:"2025-03-02"},{decision:"unknown"}])
    assert.throws(()=>evidenceFields({...record,...patch}),/TECH_INVALID/);
});
test("Only decisions with the same supplier, revision of the document, type and scope form a history",()=>{
  const groups=histories([record,{...record,revision:2},{...record,supplier:"b"},{...record,document:"e"},
    {...record,scope:"2024"},{...record,kind:"process"}]);
  assert.equal(groups.length,5);
  assert.deepEqual(groups[0].map(d=>d.revision),[2,1]);
});
