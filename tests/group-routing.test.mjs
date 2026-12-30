import test from "node:test";
import assert from "node:assert/strict";
import {groupRouting} from "../src/imports/group-routing.ts";
import {spendSettings} from "../src/db/spend-settings.ts";

const tree=()=>[
  {kind:"families",id:"f",parent:null,name:"Electronics"},
  {kind:"categories",id:"c",parent:"f",name:"ICs"},
  {kind:"subcategories",id:"s",parent:"c",name:"Controllers"}
];
test("Reimports follow a moved and renamed leaf even if the group label changed",()=>{
  const {groupFor,routes}=groupRouting("SAP:100",tree(),[{group_code:"IC",subcategory_id:"s"}],assert.fail,assert.fail);
  assert.equal(groupFor({materialGroup:"IC",groupName:"Other label"},1),"s");
  assert.equal(routes.get("IC"),"Electronics › ICs › Controllers");
});
test("Unknown groups create one stable mapping, never merge unrelated ERP codes by label",()=>{
  const nodes=tree(),created=[];
  const create=(table,row)=>{created.push({table,row});return String(created.length)};
  const first=groupRouting("SAP:100",nodes,[],create,assert.fail);
  const leaf=first.groupFor({materialGroup:"IC"},1);
  assert.equal(first.groupFor({materialGroup:"IC"},2),leaf);
  const second=groupRouting("SAGE:01",nodes,[],create,assert.fail);
  assert.notEqual(second.groupFor({materialGroup:"IC"},3),leaf);
  assert.equal(created.filter(c=>c.table==="families").length,1);
  assert.equal(created.filter(c=>c.table==="subcategories").length,0);
  assert.deepEqual(created.filter(c=>c.table==="group_destinations").map(c=>c.row.source_key),["SAP:100","SAGE:01"]);
});
test("Shared groups route directly to a family or category even with children",()=>{
  for(const [id,path] of [["f","Electronics"],["c","Electronics › ICs"]]){
    for(const source of ["SAP:100","BRITT:01"]){
      const route=groupRouting(source,tree(),[{group_code:"PK",subcategory_id:id}],assert.fail,assert.fail);
      assert.equal(route.groupFor({materialGroup:"PK"},1),id);
      assert.equal(route.routes.get("PK"),path);
    }
  }
});
test("A retired destination blocks a silent recreation",()=>{
  const nodes=tree();nodes[1].archived=true;
  const errors=[];
  const {groupFor}=groupRouting("SAP:100",nodes,[{group_code:"IC",subcategory_id:"s"}],assert.fail,(...e)=>errors.push(e));
  assert.equal(groupFor({materialGroup:"IC"},7),null);
  assert.deepEqual(errors,[[7,"groupDestination"]]);
});
test("Viewers cannot reassign groups",async()=>{
  await assert.rejects(spendSettings(null,{id:"org",role:"viewer"},"destinations",{kind:"assign"}),/DENIED/);
});

test("An archived staging family does not block new Primavera groups or change known mappings",()=>{
  const retired={id:"old",kind:"families",name:"À organiser",archived:true,parent:null};
  const nodes=[...tree(),retired],created=[];
  const create=(table,row)=>{created.push({table,row});return "new"+created.length};
  const bindings=[{group_code:"IC",subcategory_id:"s"}];
  const route=()=>groupRouting("PRIMAVERA:PT",nodes,bindings,create,assert.fail);
  const first=route();
  assert.equal(first.groupFor({materialGroup:"IC"},1),"s");
  first.groupFor({materialGroup:"NUCLEO"},2);
  route().groupFor({materialGroup:"EPI"},3);
  assert.equal(first.routes.get("NUCLEO"),"À organiser · PRIMAVERA:PT › NUCLEO");
  assert.equal(created.filter(c=>c.table==="families").length,1);
  assert.equal(retired.archived,true);
  assert.equal(retired.name,"À organiser");
});
