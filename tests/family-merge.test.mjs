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
