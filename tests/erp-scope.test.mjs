import test from "node:test";
import assert from "node:assert/strict";
import {runBatch} from "../src/db/batches.ts";

const rows=["DONGES","TRIGNAC"].map((site,i)=>({n:i+2,values:{
  site,order:String(100+i),line:"1",vendor:"42",name:"Laser",item:"42",label:"Steel",
  date:"2025-01-01",qty:"2",unit:"KG",currency:"EUR",amount:"12"
}}));
async function simulate(options={},links=[],bootstrap=true){
  const profile={site:"*",source:"BRITT:01",kind:"orders",map:Object.keys(rows[0].values),
    itemScope:"erp",vendorScope:"erp",formats:{calendar:"dmy",decimal:"dot"},...options};
  const tx=(sql,...args)=>{
    const q=sql.join("?");
    if(q.includes("from peran.memberships"))return [{role:"admin"}];
    if(q.includes("select p.* from peran.import_profiles"))return [{column_map:{profile},source_key:profile.source}];
    if(q.includes("from peran.erp_links"))return links.filter(l=>l.source_key===args[1]);
    return [];
  };
  return (await runBatch(tx,"org","user",{batch:{profile:"test",bootstrap,rows,choices:{},stamp:new Date().toISOString()}})).preview;
}

test("ERP scope shares each catalog independently across plants",async()=>{
  for(const [itemScope,vendorScope,items,suppliers] of [
    ["erp","erp",1,1],["local","erp",2,1],["erp","local",1,2],["shared","shared",1,1]
  ]){
    const p=await simulate({itemScope,vendorScope});
    assert.deepEqual(p.issues,[]);
    assert.equal(p.summary.addedItems,items);
    assert.equal(p.summary.addedSuppliers,suppliers);
  }
});

const links=["items","suppliers"].map(kind=>({source_key:"BRITT:01",site_id:"prior",kind,
  external_code:"42",...(kind==="items"?{item_id:"i"}:{supplier_id:"s"})}));
test("Existing links work on another site without bootstrap and stay within the ERP",async()=>{
  const p=await simulate({},links,false);
  assert.deepEqual(p.issues,[]);
  assert.equal(p.summary.addedItems+p.summary.addedSuppliers,0);
  const other=await simulate({source:"OTHER:01"},links);
  assert.equal(other.summary.addedItems+other.summary.addedSuppliers,2);
});
test("Disagreeing site links block ERP matching",async()=>{
  const p=await simulate({},[...links,{...links[0],site_id:"another",item_id:"different"}]);
  assert.ok(p.issues.some(i=>i.reason==="erpConflict"));
  assert.equal(p.ready,false);
});
