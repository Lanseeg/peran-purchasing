import test from "node:test";
import assert from "node:assert/strict";
import {identify,reconcile,duplicates} from "../src/imports/models.ts";
import {prepare,extract} from "../src/imports/batch.ts";
const headers="Purchasing Document|Item|Document Date|Purchasing Doc. Type|Purch. Doc. Category|Purchasing Organization|Purchasing Group|Company Code|Plant|Storage Location|Supplier|Supplier Name|Material|Short Text|Material Group|Material Group Desc.|Item Category|Acct Assignment Cat.|Cost Center|Order Quantity|Order Unit|Net Price|Price Unit|Currency|Net Order Value|Exchange Rate|Net Order Value (EUR)|Delivery Date|Still to be Delivered (Qty)|Still to be Delivered (Value)|Still to be Invoiced (Qty)|Still to be Invoiced (Value)|Delivery Completed|Deletion Indicator|Returns Item|Outline Agreement|Incoterms|Payment Terms|Created By".split("|");
const {map}=reconcile(headers);
const profile={kind:"orders",headers,map,site:"*",header:1,formats:{decimal:"dot",calendar:"dmy"}};
const sample=["04001","010","01/02/2027","NB","F","BUY","005","C","0010","0001","003","Sample","","Service","M","Maintenance","D","K","CC1",2,"H",50,1,"USD",100,.85,85,"02/02/2027",1,50,2,100,"","","X"];
test("ME80FN with remaining quantities is a purchase order export",()=>{
  assert.equal(identify(headers),"orders");
  assert.ok(map.every(Boolean));assert.equal(duplicates(map),false);
  assert.deepEqual(map.slice(23,27),["currency","amount","rate","eur"]);
  assert.deepEqual(reconcile(["EBELN","EBELP","Material","Société","Magasin","Einkaufsgruppe","KOSTL","MATKL","LOEKZ"]).map,
    ["order","line","item","company","storage","buyerGroup","costCenter","materialGroup","deleted"]);
});
test("A return is negative once. No material is invented. Duplicate rows net once.",()=>{
  const negative=sample.slice();negative[24]=-100;negative[26]=-85;
  const result=prepare(extract([headers,sample,negative],profile),profile);
  assert.deepEqual(result.issues,[]);assert.deepEqual(result.duplicates,[3]);
  const {v}=result.entries[0];
  assert.equal(v.amount,"-100");assert.equal(v.eur,"-85");assert.equal(v.item,undefined);
  assert.equal(v.storage,"0001");assert.equal(v.site,"0010");
});
test("an unknown deletion code, missing plant or conflicting values require review",()=>{
  for(const [index,value] of [[33,"?"],[8,""]]){
    const bad=sample.slice();bad[index]=value;
    assert.ok(prepare(extract([headers,bad],profile),profile).issues.length);
  }
  const other=sample.slice();other[24]=300;
  assert.equal(prepare(extract([headers,sample,other],profile),profile).issues.length,2);
});
