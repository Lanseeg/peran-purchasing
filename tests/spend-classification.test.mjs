import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {availableAxes,branchSlice,categorySlice,destinations,matchingDestination,unclassifiedLines} from "../src/app/spend-classification.ts";

const tree=[
  {id:"f",level:"family",name:"ERP · SAP:100",lines:32,items:0},
  {id:"c",level:"category",name:"C-EQ · Capital equipment",parent:"f",lines:32,items:0},
  {id:"s",level:"sub",name:"C-EQ",parent:"c",lines:32,items:0},
];

test("Lines classified by rule count once even without items or in archived families",()=>{
  assert.equal(unclassifiedLines([],1509),1509);
  assert.equal(unclassifiedLines(tree,1509),1477);
  assert.equal(unclassifiedLines([...tree,{level:"family",archived:true,lines:409}],1509),1068);
});

test("An ERP suggestion requires one exact, active path in the right source",()=>{
  const match=nodes=>matchingDestination(destinations(nodes),"SAP:100","C-EQ");
  assert.equal(match(tree).id,"s");
  assert.equal(match([{...tree[0],name:"ERP · SAP:101"},...tree.slice(1)]),undefined);
  assert.equal(match([tree[0],{...tree[1],name:"C-EQ2"},tree[2]]),undefined);
  assert.equal(match([...tree,{...tree[2],id:"other"}]),undefined);
  assert.equal(match(tree.slice(1)),undefined);
  for(const node of tree)assert.equal(match(tree.map(n=>n===node?{...n,archived:true}:n)),undefined);
});

test("French and English messages have matching parameters and French formal address",()=>{
  const read=lang=>JSON.parse(readFileSync(new URL("../src/app/"+lang+".json",import.meta.url),"utf8"));
  const fr=read("fr"),en=read("en");
  const parameters=s=>(s.match(/{{[^}]+}}/g)??[]).sort();
  for(const [key,value] of Object.entries(fr)){
    assert.doesNotMatch(value,/(?<!\p{L})(?:tu|te|toi|ton|ta|tes|choisis|vérifie|clique|sélectionne|saisis|précise|ouvre|essaie|réessaie)(?!\p{L})/iu,key);
    assert.deepEqual(parameters(value),parameters(en[key]),key);
  }
});

test("Only a unique repeated ERP code bypasses the intermediate chart",()=>{
  assert.deepEqual(categorySlice(tree,"c"),{category:"c",sub:"s"});
  assert.deepEqual(categorySlice(tree,"none"),{category:"none"});
  for(const extra of [{name:"New label"},{archived:true}])
    assert.deepEqual(categorySlice([...tree.slice(0,2),{...tree[2],...extra}],"c"),{category:"c"});
  assert.deepEqual(categorySlice([...tree,{...tree[2],id:"second",archived:true}],"c"),{category:"c"});
});

test("Family navigation follows recursive children and opens direct spend without looping",()=>{
  const nodes=[{id:"f",level:"family",name:"Indirect",parent:null},
    {id:"c",level:"category",name:"Packaging",parent:"f",directLines:2},
    {id:"b",level:"sub",name:"Boxes",parent:"c"},
    {id:"z",level:"sub",name:"Large",parent:"c",treeParent:"b"}];
  assert.deepEqual(branchSlice(nodes,"f"),{treeParent:"f",rank:"category"});
  assert.equal(branchSlice(nodes,"c","f").treeParent,"c");
  assert.deepEqual(branchSlice(nodes,"c","c"),{sub:"c"});
  assert.equal(branchSlice(nodes,"b","c").treeParent,"b");
  assert.deepEqual(branchSlice(nodes,"z","b"),{sub:"z"});
  assert.deepEqual(branchSlice(nodes,"none"),{category:"none"});
});

test("Spend offers only meaningful groupings inside a branch and site",()=>{
  const axes=["family","category","supplier","item","plants"];
  assert.deepEqual(availableAxes(axes,{},false),axes);
  assert.deepEqual(availableAxes(axes,{treeParent:"raw"},false),axes.slice(1));
  assert.deepEqual(availableAxes(axes,{sub:"M-ME"},false),["supplier","item","plants"]);
  assert.deepEqual(availableAxes(axes,{sub:"M-ME"},true),["supplier","item"]);
  assert.deepEqual(availableAxes(axes,{focus:{kind:"item",code:"A"}},false),["supplier","plants"]);
  assert.deepEqual(availableAxes(axes,{focus:{kind:"supplier",code:"B"}},true),["item"]);
});
