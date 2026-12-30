import test from "node:test";
import assert from "node:assert/strict";
import {groupRouting} from "../src/imports/group-routing.ts";
import {archiveLinks,directLeaves,dropAction} from "../src/app/tree-actions.ts";

test("empty catalog cards can still require an archive transfer",()=>{
  const empty={items:0,lines:0};
  const blocked=(node,children=0)=>Object.values(archiveLinks(node,children)).some(Boolean);
  assert.equal(blocked(empty),false);
  for(const key of ["items","lines","rules","mappings","archivedItems"])assert.equal(blocked({...empty,[key]:1}),true);
  assert.equal(blocked(empty,1),true);
});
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
  assert.equal(dropAction({...c,parent:"old"},f,index),"choose");
  assert.equal(dropAction(c,{...c,id:"c2"},index),"choose");
  assert.equal(dropAction(s,z,index),"invalid");
  for(const from of [f,c,s])for(const to of [f,c,s]){
    assert.equal(dropAction(from,{...to,id:"other",parent:null},index),"choose");
    assert.equal(dropAction(from,from,index),"invalid");
  }
  assert.equal(dropAction(s,y,index),"choose");
  assert.equal(dropAction(z,c,index),"choose");
  assert.equal(dropAction(z,x,index),"merge");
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
