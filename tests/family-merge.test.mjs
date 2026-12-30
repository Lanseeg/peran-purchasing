import test from "node:test";
import assert from "node:assert/strict";
import {saveSegment} from "../src/db/segments.ts";
import {groupRouting} from "../src/imports/group-routing.ts";

const org="00000000-0000-0000-0000-000000000001";
const leaf={operation:"merge",level:"sub",name:"Chip",parent:org,revision:1,targetRevision:2,
  id:"10000000-0000-0000-0000-000000000001",target:"20000000-0000-0000-0000-000000000002"};

test("A stale destination cannot modify classification or archive the source",async()=>{
  const statements=[];
  const sql=(parts,...args)=>{
    const text=parts.reduce((s,p,i)=>s+(i?args[i-1]:"")+p,"").trim();
    statements.push(text);
    return text.startsWith("select id")?(text.includes(leaf.target)?[]:[{id:leaf.id}]):text;
  };
  await assert.rejects(saveSegment(sql,org,leaf),/STALE_SEGMENT/);
  assert.ok(!statements.some(s=>s.startsWith("update")));
});

test("Merging a leaf redirects catalog, rules and future ERP imports in the same organization",async()=>{
  const statements=[];
  const sql=(parts,...args)=>{
    const text=parts.reduce((s,p,i)=>s+(i?args[i-1]:"")+p,"").trim();
    statements.push(text);
    return text.startsWith("select id")?[{id:leaf.id}]:text;
  };
  await saveSegment(sql,org,leaf);
  for(const table of ["items","classification_rules","group_destinations"]){
    const query=statements.find(s=>s.startsWith("update peran."+table));
    assert.ok(query.includes("organization_id="+org)&&query.includes("set subcategory_id="+leaf.target)&&query.includes("and subcategory_id="+leaf.id));
  }
  assert.ok(statements.at(-1).includes("archived=true"));
  const catalog=[{id:"f",name:"New family",parent:null,kind:"families"},
    {id:"c",name:"New category",parent:"f",kind:"categories"},
    {id:leaf.target,name:"New leaf",parent:"c",kind:"subcategories"}];
  for(const source of ["SAP:100","SAGE:01"]){
    const {groupFor}=groupRouting(source,catalog,[{group_code:"IC",subcategory_id:leaf.target}],assert.fail,assert.fail);
    assert.equal(groupFor({materialGroup:"IC"},2),leaf.target);
  }
});

function promotionDB({existing=false,children=[],sole=false}={}){
  const writes=[];
  const sql=(parts,...args)=>{
    const text=parts.reduce((s,p,i)=>s+(i?args[i-1]:"")+p,"").trim().replace(/\s+/g," ");
    if(text.startsWith("select id from peran.subcategories")&&text.includes("revision="))return [{id:leaf.id}];
    if(text.startsWith("select id from peran.categories")&&text.includes("revision="))return [{id:leaf.id}];
    if(text.startsWith("with recursive branch"))return [{id:leaf.id}];
    if(text.startsWith("select c.family_id"))return [{family_id:"original",revision:2,sole}];
    if(text.startsWith("select id from peran.categories"))return existing?[{id:org}]:[];
    if(text.startsWith("select id,name,revision from peran.subcategories"))return children;
    if(text.startsWith("select parent_sub_id"))return [{parent_sub_id:null}];
    if(text.startsWith("select 1 from peran.items"))return [];
    if(text.startsWith("select id from peran.subcategories"))return sole?[]:[{id:leaf.target}];
    if(text.startsWith("select revision from peran.families"))return [{revision:2}];
    if(text.startsWith("select id from"))return [];
    if(/^(insert|update|delete)/.test(text)){
      writes.push(text);
      return [{id:"created-"+writes.length}];
    }
    return text;
  };
  return {sql,writes};
}
test("Raising EMBALLAGE reuses the P-PK card without detaching items, orders or ERP bindings",async()=>{
  const {sql,writes}=promotionDB({sole:true});
  await saveSegment(sql,org,{...promote,name:"EMBALLAGE",branches:[{...promote.branches[0],category:"EMBALLAGE"}]});
  assert.ok(writes[0].startsWith("update peran.categories set name=EMBALLAGE"));
  assert.ok(!writes.some(q=>q.startsWith("insert")||q.includes("General")));
  for(const t of ["items","classification_rules","group_destinations"])
    assert.ok(writes.some(q=>q.startsWith("update peran."+t+" set subcategory_id="+org)));
  assert.match(writes.at(-1),/archived=true/);
});

const promote={operation:"promote",level:"sub",name:"Steel",parent:org,id:leaf.id,revision:1,parentRevision:2,
  branches:[{id:leaf.id,revision:1,category:"Steel",leaf:"General"}]};

test("Subcategory promotion binds ERP directly to the chosen category",async()=>{
  for(const existing of [false,true]){
    const {sql,writes}=promotionDB({existing});
    await saveSegment(sql,org,promote);
    const target=existing?org:"created-1";
    assert.ok(writes.some(q=>q.startsWith("update peran.group_destinations set subcategory_id="+target)));
    if(!existing)assert.match(writes[0],/insert into peran.categories.*original,Steel/);
    assert.ok(writes.at(-1).endsWith("and id="+leaf.id));
  }
});

test("Promoting a category lifts its children without wrapping the old category",async()=>{
  const children=[{id:leaf.id,revision:2,name:"A"},{id:leaf.target,revision:3,name:"B"}];
  const change={...promote,level:"category",branches:children.map((c,i)=>({...c,category:"Sheet "+i,leaf:"General"}))};
  const {sql,writes}=promotionDB({children});
  await saveSegment(sql,org,change);
  assert.match(writes[0],/insert into peran.families/);
  assert.equal(writes.filter(q=>q.startsWith("insert into peran.categories")).length,2);
  assert.equal(writes.filter(q=>q.startsWith("update peran.subcategories")).length,4);
  assert.ok(writes.some(q=>q.startsWith("update peran.categories set archived=true")));
  assert.ok(!writes.some(q=>q.includes("set family_id=")));
  assert.match(writes.at(-1),/insert into peran.buyer_scopes/);
  for(const branches of [change.branches.slice(1),[...change.branches].reverse().map(b=>({...b,revision:9}))]){
    const stale=promotionDB({children});
    await assert.rejects(saveSegment(stale.sql,org,{...change,branches}),/STALE_SEGMENT/);
    assert.deepEqual(stale.writes,[]);
  }
});

test("Promotion rejects stale parents before writing",async()=>{
  const {sql,writes}=promotionDB();
  await assert.rejects(saveSegment(sql,org,{...promote,parentRevision:3}),/STALE_SEGMENT/);
  assert.deepEqual(writes,[]);
});
