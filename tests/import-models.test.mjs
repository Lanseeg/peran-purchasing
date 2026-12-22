import test from "node:test";
import assert from "node:assert/strict";
import {identify,reconcile,duplicates} from "../src/imports/models.ts";
const headers=["Commande","Poste","artRef","Commentaires"];
const profile={headers,map:["order","line","item","ignore"]};
test("Order books, receipts and purchase lines are distinct",()=>{
  assert.equal(identify(headers),"orders");
  assert.equal(identify([...headers,"Reste à livrer"]),"book");
  assert.equal(identify([...headers,"Document article"]),"receipts");
  assert.equal(identify(["Fournisseur","Nom"]),"suppliers");
  assert.equal(identify(["artRef","Désignation"]),"items");
});
test("Reordered headings preserve confirmed choices including ignored fields",()=>{
  const result=reconcile(["POSTE","commande"," Commentaires ","artRef"],profile);
  assert.ok(result.exact);
  assert.deepEqual(result.map,["line","order","ignore","item"]);
});
test("New and renamed headings require review, even for known aliases",()=>{
  const result=reconcile(["Commande","Poste","refArt","X"],profile);
  assert.deepEqual(result.removed,["artRef","Commentaires"]);
  assert.deepEqual(result.added,["refArt","X"]);
  assert.deepEqual(result.map,["order","line","",""]);
  assert.equal(reconcile(["refArt"]).map[0],"item");
});
test("Blank, duplicate and reused fields cannot silently match",()=>{
  assert.ok(reconcile([" ","Poste"]).ambiguous);
  assert.ok(reconcile(["Poste","poste"]).ambiguous);
  assert.ok(duplicates(["item","item"]));
  assert.ok(!duplicates(["ignore","ignore"]));
});
