import test from "node:test";
import assert from "node:assert/strict";
import {prepare,extract} from "../src/imports/batch.ts";
import {duplicates,mapped} from "../src/imports/models.ts";
import {resetData} from "../src/db/reset-data.ts";

test("ME80FN combined references preserve leading zeros and feed normal fields",()=>{
  const map=["order","line","vendorCombined","itemCombined","date","qty","unit","amount","currency"];
  const p={kind:"orders",map,header:1,headers:map,formats:{decimal:"dot",calendar:"dmy"}};
  const cells=["A",1,"0012667 Super Industries Inc.","AX-04 Vis M4","2026-03-01",2,"EA",10,"EUR"];
  const result=prepare(extract([map,cells],p),p);
  assert.deepEqual(result.issues,[]);
  const v=result.entries[0].v;
  assert.deepEqual([v.vendor,v.name,v.item,v.label],["0012667","Super Industries Inc.","AX-04","Vis M4"]);
  assert.ok(mapped(map,"item")&&mapped(map,"vendor"));
  assert.equal(duplicates([...map,"label"]),true);
  assert.equal(duplicates([...map,"name"]),true);
});
test("Separate codes must agree and ordinary descriptions are never split",()=>{
  function run(values){
    return prepare([{n:2,values}],{kind:"suppliers",map:Object.keys(values),header:1});
  }
  assert.ok(run({vendor:"12",vendorCombined:"13 Super"}).issues.length);
  assert.ok(run({vendorCombined:"12667"}).issues.length);
  assert.deepEqual(run({vendor:"12",vendorCombined:"12 Super"}).issues,[]);
  assert.equal(run({vendor:"12",name:"3M France"}).entries[0].v.name,"3M France");
});

const org="11111111-2222-3333-4444-555555555555";
function mock(admin){
  const deleted=[];
  function tx(query,...values){
    if(typeof query==="string")return query;
    const sql=query.join("?").trim();
    if(sql.startsWith("select")){
      assert.match(sql,/m.active and m.role='admin'/);
      assert.match(sql,/for update of o,m/);
      assert.deepEqual(values,[org,"actor"]);
      return admin?[{name:"Demo"}]:[];
    }
    if(sql==="delete from peran.classification_rules where organization_id=? and source_profile=?"){
      assert.deepEqual(values,[org,"spend:material:line:"]);
      deleted.push("line-rules");
      return;
    }
    assert.equal(sql,"delete from peran.? where organization_id=?");
    assert.equal(values[1],org);
    deleted.push(values[0]);
  }
  return {tx,deleted};
}
test("Reset denies non-admin, wrong name, demo and unknown scope before deletion",async()=>{
  for(const [admin,id,name,scope] of [[false,org,"Demo","purchases"],[true,org,"Other","catalog"],
    [true,"dd08d32b-78fb-4666-a68d-5b63a633c701","Demo","catalog"],[true,org,"Demo","unknown"]]){
    const {tx,deleted}=mock(admin);
    await assert.rejects(resetData(tx,"actor",id,name,scope),/DENIED/);
    assert.deepEqual(deleted,[]);
  }
});
test("Reset scopes preserve identity, permissions and preferences",async()=>{
  for(const scope of ["purchases","catalog"]){
    const {tx,deleted}=mock(true);
    await resetData(tx,"actor",org,"Demo",scope);
    assert.equal(deleted.includes("line-rules"),scope==="purchases");
    for(const table of ["purchase_orders","purchase_order_lines","goods_receipts","import_runs"])assert.ok(deleted.includes(table));
    for(const table of ["suppliers","items","technical_documents","sites","import_profiles"])assert.equal(deleted.includes(table),scope==="catalog");
    for(const table of ["organizations","memberships","user_preferences","fx_delegations","fx_settings","fx_rates"])assert.ok(!deleted.includes(table));
  }
});
