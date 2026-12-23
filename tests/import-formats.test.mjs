import test from "node:test";
import assert from "node:assert/strict";
import {identify,reconcile} from "../src/imports/models.ts";
import {numberText,dateText,scan,findHeader,interpretation} from "../src/imports/formats.ts";

test("SAP titles and international labels",()=>{
  const header=["EBELN","EBELP","MATNR","NETWR","BEDAT"];
  assert.equal(findHeader([["Exports"],[],header,["00001"]]),3);
  assert.equal(identify(header),"orders");
  assert.equal(identify(["Bestellung","Position","Offene Menge"]),"book");
  assert.equal(identify(["MBLNR","MJAHR","ZEILE"]),"receipts");
  assert.deepEqual(reconcile(["Purchasing Document","Item","Material"]).map,["order","line","item"]);
});
test("Decimal strings retain precision, SAP trailing signs and grouping",()=>{
  assert.equal(numberText("1.234,56-","comma"),"-1234.56");
  assert.equal(numberText("2 340,01","comma"),"2340.01");
  assert.equal(numberText("1,234.567890123456789","dot"),"1234.567890123456789");
  assert.equal(numberText("1,23,4","dot"),null);
  assert.equal(numberText("12,34","dot"),null);
  assert.equal(numberText(12.5,"comma"),"12.5");
});
test("Dates reject rollover and are independent of browser timezone",()=>{
  assert.equal(dateText("29.02.2024","dmy"),"2024-02-29");
  assert.equal(dateText("20260229","mdy"),null);
  assert.equal(dateText("2026-12-01","mdy"),"2026-12-01");
  assert.equal(dateText("04/05/2026","mdy"),"2026-04-05");
  assert.equal(dateText("04/05/2026","dmy"),"2026-05-04");
});
test("Ambiguity is retained and invalid cells beyond preview are reported",()=>{
  const rows=[["Amount","Date"],["1,234","04/05/2026"]];
  const {numbers,dates}=scan(rows,1,["amount","date"]);
  assert.deepEqual([numbers.sample.first,numbers.sample.second],["1.234","1234"]);
  assert.notEqual(dates.sample.first,dates.sample.second);
  rows.push(...Array(100).fill(["",""]),["12.30","31/02/2026"]);
  assert.equal(scan(rows,1,["amount","date"]).dates.badA.row,103);
  assert.equal(scan(rows,1,["amount","ignore"]).dates.count,0);
});

test("Excel values require no source format and date previews never include time",()=>{
  const {numbers,dates}=scan([[],[7500,new Date("2026-01-02T00:00:00Z")],[12.35,null]],1,["amount","date"]);
  assert.equal(interpretation(numbers),"native");
  assert.equal(numbers.sample.raw,"12.35");
  assert.equal(interpretation(dates),"native");
  assert.equal(dates.sample.raw,"2026-01-02");
});
test("File-wide format evidence, ambiguity and mixed formats",()=>{
  const read=(...rows)=>Object.values(scan([[],...rows],1,["amount","date"])).map(interpretation);
  assert.deepEqual(read(["7500","2026-01-02"]),["same","same"]);
  assert.deepEqual(read(["1,234","04/05/2026"]),["choose","choose"]);
  assert.deepEqual(read(["1,234","04/05/2026"],["12.35","21/05/2026"]),["second","first"]);
  assert.deepEqual(read(["12,35","05/21/2026"],["12.35","21/05/2026"]),["conflict","conflict"]);
});
