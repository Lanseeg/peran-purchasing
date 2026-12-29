import test from "node:test";
import assert from "node:assert/strict";
import {groupRouting} from "../src/imports/group-routing.ts";
import {directLeaves,dropAction} from "../src/app/tree-actions.ts";
import {destinations} from "../src/app/spend-classification.ts";

const tree=[
  {id:"f",parent:null,level:"family",name:"Indirect Procurement"},
  {id:"c",parent:"f",level:"category",name:"Temporary labour"},
  {id:"s",parent:"c",level:"sub",name:"France"},
  {id:"x",parent:"s",level:"sub",name:"West"},
  {id:"z",parent:"x",level:"sub",name:"Donges"},
  {id:"y",parent:"c",level:"sub",name:"Other"}
];
test("Free placement distinguishes moves, merges and nested groups and rejects cycles",()=>{
  const index=new Map(tree.map(n=>[n.id,n]));
  const [f,c,s,x,z,y]=tree;
  assert.equal(dropAction({...c,parent:"old"},f,index),"move");
  assert.equal(dropAction(c,{...c,id:"c2"},index),"merge");
  assert.equal(dropAction(s,z,index),"invalid");
  assert.equal(dropAction(s,y,index),"choose");
  assert.equal(dropAction(z,c,index),"move");
  assert.equal(dropAction(z,x,index),"invalid");
});
test("Reimports and the destination picker agree on recursive paths for multiple ERP sources",()=>{
  const rows=tree.map(n=>({...n,kind:({family:"families",category:"categories",sub:"subcategories"})[n.level]}));
  const options=destinations(tree.map(n=>n.level==="sub"?{...n,parent:"c",treeParent:n.parent==="c"?null:n.parent}:n));
  for(const key of ["SAP:100","BRITT:01"]){
    const {groupFor,routes}=groupRouting(key,rows,[{group_code:"A",subcategory_id:"z"}],assert.fail,assert.fail);
    assert.equal(groupFor({materialGroup:"A"},1),"z");
    assert.equal(routes.get("A"),"Indirect Procurement › Temporary labour › France › West › Donges");
    assert.equal(options.find(o=>o.id==="z").name,routes.get("A"));
  }
});

test("A single generic assignment is compacted only when it has no descendants",()=>{
  const [f,c,s,x]=tree;
  const generic={...s,name:"Général"};
  assert.equal(directLeaves([f,c,generic]).get(c.id),s.id);
  assert.equal(directLeaves([f,c,generic,x]).size,0);
  assert.equal(directLeaves([f,c,generic,tree[5]]).size,0);
});
