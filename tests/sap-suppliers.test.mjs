import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {identify,reconcile} from "../src/imports/models.ts";
test("Supplier ERP example maps twelve columns, including SAP technical headers",()=>{
  const header=readFileSync(new URL("../examples/sap-fournisseurs-11.csv",import.meta.url),"utf8").split(/\r?\n/)[0].split(";");
  assert.equal(identify(header),"suppliers");
  assert.deepEqual(reconcile(header).map,["vendor","name","street","postcode","city","country","phone","email","vat","terms","incoterm","industry"]);
});
