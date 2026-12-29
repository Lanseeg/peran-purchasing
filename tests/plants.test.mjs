import test from "node:test";
import assert from "node:assert/strict";
import {administer} from "../src/db/administration.ts";
import {segments} from "../src/db/segments.ts";
import {purchasing} from "../src/db/purchasing.ts";

const org="20000000-1111-1111-1111-111111111111";
const id="30000000-1111-1111-1111-111111111111";

test("Archives require organization admin and an in-scope site in the previous state",async()=>{
  const change={kind:"plantArchive",id,archived:true};
  await assert.rejects(administer(async()=>[],org,id,change),/DENIED/);
  const tx=(q,...v)=>{
    if(q.join("").includes("for update"))return "";
    if(q.join("").includes("organizations"))return [{name:"Test"}];
    assert.match(q.join("?"),/organization_id=\? and id=\? and archived<>/);
    assert.deepEqual(v,[true,org,id,true]);
    return [];
  };
  await assert.rejects(administer(tx,org,id,change),/ADMIN_STALE/);
});
test("A merged branch lists all active ERP sources once",async()=>{
  const tree=await segments(async()=>[
    {id:"f",level:"family"},{id:"c",parent:"f",level:"category"},
    {id:"a",parent:"c",level:"sub",sources:["SAP:100"]},
    {id:"b",parent:"c",level:"sub",sources:["SAP:100","SAGE:01"]}
  ],org);
  assert.deepEqual(tree[0].sources,["SAGE:01","SAP:100"]);
});
test("Site ranking includes coordinates and preserves the plant in supplier queries",async()=>{
  const queries=[];
  const tx=(q,...v)=>{
    const sql=q.reduce((a,b,i)=>a+(i?["string","number"].includes(typeof v[i-1])?v[i-1]:"?":"")+b,"");
    queries.push(sql);
    return sql.includes("from priced group")||sql.includes("select id,latitude")?[]:sql;
  };
  const ranked=await purchasing(tx,{organization:org},{rank:"plants",basis:"erp"});
  assert.equal(ranked.kind,"plants");
  assert.ok(queries.some(q=>q.includes("join peran.sites p")&&q.includes("count(distinct site_id)")));
  const detail=await purchasing(tx,{organization:org},{rank:"supplier",plant:id,year:2026});
  assert.equal(detail.kind,"supplier");
  assert.ok(queries.some(q=>q.includes("l.site_id::text="+id)&&q.includes("make_date(2026")));
});
