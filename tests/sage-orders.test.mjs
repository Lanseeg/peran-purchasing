import test from "node:test";
import assert from "node:assert/strict";
import {identify,sageOrders,suggestMapping} from "../src/imports/models.ts";
import {prepare,extract} from "../src/imports/batch.ts";
import {statusChoices} from "../src/imports/status-rules.ts";

test("Sage 100 PO distinguishes extended amounts, unit costs, warehouses and groups",()=>{
  const headers="PurchaseOrderNo LineNo PurchaseOrderDate VendorNo VendorName ItemCode ItemCodeDesc ProductLine UnitOfMeasure QuantityOrdered UnitCost ExtensionAmt QuantityReceived RequiredDate LastReceiptDate OrderStatus WarehouseCode TermsCode CurrencyCode".split(" ");
  const map=suggestMapping(headers,[]);
  assert.equal(identify(headers),"orders");
  assert.equal(sageOrders(["ExtensionAmt","UnitCost"]),false);
  assert.deepEqual(map,"order line date vendor name item label materialGroup unit qty unitPrice amount receivedQty due deliveredOn deleted storage terms currency".split(" "));
  const row=(line,status)=>["0001",line,"2025-03-01","V1","Vendor","I1","Bolt","Parts","EA","2","34.82","69.64","0","2025-04-15","",status,"000","NET30","USD"];
  const p={kind:"orders",map,header:1,headers,site:"US-01",formats:{decimal:"dot",calendar:"mdy",statuses:statusChoices(["Open","Cancelled"])}};
  const result=prepare(extract([headers,row("1","Open"),row("2","Cancelled")],p),p);
  assert.deepEqual(result.issues,[]);
  const [a,b]=result.entries.map(e=>e.v);
  assert.equal(a.order,"0001");
  assert.equal(Number(a.amount),69.64);
  assert.equal(a.currency,"USD");
  assert.equal(a.storage,"000");
  assert.equal(a.materialGroup,"Parts");
  assert.equal(a.deleted,undefined);
  assert.equal(b.deleted,"X");
});
