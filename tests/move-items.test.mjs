import test from "node:test";
import assert from "node:assert/strict";
import {saveSegment} from "../src/db/segments.ts";

const org="11111111-1111-4111-8111-111111111111";
const move={operation:"moveItems",target:"22222222-2222-4222-8222-222222222222",targetRevision:3,
  items:["a","b"].map((digit,i)=>({id:digit.repeat(8)+"-1111-4111-8111-111111111111",revision:i+1}))};

function transaction(available=true,count=2){
  const writes=[];
  function tx(parts,...args){
    const query=parts.join("?").trim();
    assert.ok(args.includes(org));
    if(query.startsWith("select id from peran.classification_targets")){
      assert.ok(args.includes(move.targetRevision)&&args.includes(move.target));
      assert.match(query,/not archived/);
      return available?[{id:move.target}]:[];
    }
    assert.match(query,/^update peran.items i set subcategory_id=/);
    assert.match(query,/i.revision=r.revision and not i.archived/);
    writes.push(JSON.parse(args[1]));
    return move.items.slice(0,count);
  }
  return {tx,writes};
}

test("A selection changes only item assignments in one update",async()=>{
  const {tx,writes}=transaction();
  await saveSegment(tx,org,move);
  assert.deepEqual(writes,[move.items]);
});
test("Empty, duplicate and invalid selections are rejected before writes",async()=>{
  for(const items of [[],[move.items[0],move.items[0]],[{...move.items[0],revision:null}]]){
    await assert.rejects(saveSegment(assert.fail,org,{...move,items}),/INVALID_SEGMENT/);
  }
});
test("An unavailable destination or stale item aborts the transaction",async()=>{
  const {tx,writes}=transaction(false);
  await assert.rejects(saveSegment(tx,org,move),/STALE_SEGMENT/);
  assert.equal(writes.length,0);
  await assert.rejects(saveSegment(transaction(true,1).tx,org,move),/STALE_SEGMENT/);
});
