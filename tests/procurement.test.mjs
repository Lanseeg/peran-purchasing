import test from "node:test";
import assert from "node:assert/strict";
import {procurement} from "../src/db/procurement.ts";

test("Procurement rejects invalid filters before querying",async()=>{
  for(const filter of [null,{year:1},{plant:[]},{band:7},{band:-1},{buyer:42},{planner:{}},{page:-1},{page:1.5}]){
    await assert.rejects(procurement(()=>assert.fail(), "org",filter),/INVALID_ORDER/);
  }
});
test("Procurement uses one parameterized read with a bounded page",async()=>{
  const statements=[];
  const tx=(parts,...args)=>{
    const sql=parts.join("?");
    statements.push({sql,args});
    if(sql.includes("json_build_object"))return [{book:{matches:4}}];
    return {sql,args};
  };
  const filter={supplier:"supplier-1",plant:"site-1",buyer:"buyer-1",planner:"planner-1",year:2026,band:2,page:1};
  assert.equal((await procurement(tx,"org-1",filter)).matches,4);
  const statement=statements.at(-1);
  assert.match(statement.sql,/limit 40 offset/i);
  assert.ok(statement.args.includes("org-1"));
  for(const value of [filter.supplier,filter.plant,filter.buyer,filter.planner,filter.year,filter.band]){
    assert.ok(statements.some(s=>s.args.includes(value)));
  }
  for(const {sql} of statements)assert.doesNotMatch(sql,/\b(insert|update|delete|merge|truncate)\b/i);
});
