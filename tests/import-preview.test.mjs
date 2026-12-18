import { test } from "node:test";
import assert from "node:assert/strict";
import { matchColumns, classifyRows } from "../src/imports/preview.mts";

test("Column order and spacing are not significant", () => {
  const map = { order: "Purchasing Document", line: "Item" };
  assert.deepEqual(matchColumns(["Item","Note"," purchasing  DOCUMENT "],map), {order:2,line:0});
  assert.deepEqual(matchColumns(["Poste","Commande"],{line:"Poste",order:"Commande"}), {line:0,order:1});
});
test("Missing, ambiguous and reused columns require review", () => {
  assert.throws(()=>matchColumns(["Item"],{line:"Poste"}),/MISSING_COLUMN/);
  assert.throws(()=>matchColumns(["Item","ITEM"],{line:"Item"}),/AMBIGUOUS_COLUMN/);
  assert.throws(()=>matchColumns(["Item"],{line:"Item",article:"Item"}),/COLUMN_REUSED/);
});
test("Contradictory groups are entirely quarantined, including the first row", () => {
  const data = ["100","100","105","40","40","80"].map((amount,i)=>({
    sheetRow:i+2,orderNumber:i===5?"0012":"12",lineNo:i<3?Number("00010"):20,amount
  }));
  const r = classifyRows(data, row=>row.amount);
  assert.deepEqual(r.conflict,[2,3,4]);
  assert.deepEqual(r.duplicate,[6]);
  assert.deepEqual(r.accepted.map(row=>row.sheetRow),[5,7]);
});
