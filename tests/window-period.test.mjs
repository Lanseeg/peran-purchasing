import test from "node:test";
import assert from "node:assert/strict";
import {readPeriods,windowYear} from "../src/app/session-year.ts";
import {priceHistory} from "../src/db/card-metrics.ts";
import {matrix} from "../src/db/kraljic.ts";
import {breakdown} from "../src/db/erp-breakdown.ts";
import {compareSuppliers} from "../src/db/supplier-comparison.ts";

test("Current year defaults do not override explicit all-periods or another window",()=>{
  const state={"a:org:spend":null,"a:org:spend.2":2025};
  assert.equal(windowYear(state,"a:org:spend",2026),undefined);
  assert.equal(windowYear(state,"a:org:spend.2",2026),2025);
  assert.equal(windowYear(state,"b:org:spend",2026),2026);
  assert.equal(windowYear(state,"a:other:spend",2027),2027);
  assert.deepEqual(readPeriods(),{});
});

test("Every specialized spend report scopes purchase lines to the selected site",async()=>{
  for(const run of [
    tx=>priceHistory(tx,"org","plant"),
    tx=>matrix(tx,"org","category",2026,null,"EUR",true,"plant"),
    tx=>breakdown(tx,"org","site",2026,"plant"),
    tx=>compareSuppliers(tx,"org",2026,"EUR",true,"plant")
  ]){
    const queries=[];
    const tx=(parts,...args)=>{
      const sql=parts.reduce((s,p,i)=>s+(i?args[i-1]:"")+p,"");
      queries.push(sql);
      if(sql.includes("select distinct extract(year"))return [{year:2026}];
      if(sql.includes("with rates")||sql.includes("with monthly")||sql.includes("with base"))return [];
      return sql;
    };
    await run(tx);
    assert.ok(queries.some(sql=>sql.includes("l.site_id::text=plant")&&sql.includes("purchase_order_lines")));
  }
});
