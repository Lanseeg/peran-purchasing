import test from "node:test";
import assert from "node:assert/strict";
import {footprint} from "../src/db/footprint.ts";

test("Families reads item references from scoped lines without private ERP tables",async()=>{
  const tx=(parts,...values)=>parts.reduce((s,p,i)=>s+p+(values[i]??""),"");
  const sql=await footprint(tx,"org",2026,"00000000-0000-0000-0000-000000000001");
  assert.doesNotMatch(sql,/peran\.erp_links/i);
  assert.match(sql,/min\(source_item\) external_code from base/i);
  assert.match(sql,/group by item_id having min\(source_item\)=max\(source_item\)/i);
});
