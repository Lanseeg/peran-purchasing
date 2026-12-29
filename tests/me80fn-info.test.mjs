import test from "node:test";
import assert from "node:assert/strict";
import {identify,suggestMapping,suggest} from "../src/imports/models.ts";
import {columnExamples} from "../src/imports/formats.ts";
import {extract,prepare} from "../src/imports/batch.ts";
const headers=["Name of Vendor","Purchasing Document","Item","Purchasing Doc. Type","Document Date","Purchasing Info Rec.","Material","Short Text","Plant","Order Quantity","Order Unit","Currency","Net Order Value","Still to be delivered (qty)"];
const row=["0012    Test","4501","10","NB","2026-03-01","00078","","Service","C64","2","EA","EUR","20",""];
test("ME80FN with empty outstanding quantity and combined vendor is a purchase order",()=>{
  assert.equal(identify(headers),"orders");
  assert.equal(identify(["Purchasing Document","Item","Still to be delivered (qty)"]),"book");
  const map=suggestMapping(headers,[row,row]);
  assert.equal(map[0],"vendorCombined");
  assert.equal(map[5],"infoRecord");
  for(const name of ["FIA","INFNR","Purchasing Info Record"])assert.equal(suggest(name),"infoRecord");
  const profile={map,headers,header:1,kind:"orders",formats:{decimal:"dot",calendar:"dmy"}};
  const rows=extract([headers,row],profile);
  for(const site of ["C64","*"]){
    const {entries,issues}=prepare(rows,{...profile,site});
    assert.deepEqual(issues,[]);
    assert.equal(entries[0].v.infoRecord,"00078");
    assert.equal(entries[0].v.item,undefined);
  }
  assert.equal(prepare(rows,{...profile,site:"OTHER"}).issues[0].reason,"site");
});
test("Column examples skip blanks, reach later records and stay bounded",()=>{
  const rows=[["Plant"],...Array(49).fill([""]),...Array(10).fill(["C64"]),...Array.from({length:50},(_,i)=>[String(i)])];
  const examples=columnExamples(rows,1,1);
  assert.deepEqual(examples[0].slice(0,2),["C64","0"]);
  assert.equal(examples[0].length,20);
});
