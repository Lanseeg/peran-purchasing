import { test } from "node:test";
import assert from "node:assert/strict";
import { explore } from "./src/app/classification.ts";

const data = Object.freeze(["a", "b", "c", "a"].map((category, i) =>
  Object.freeze({ category, cents: 100 * (i + 1) })));
const rules = new Map([["a", ["F", "C", "A"]], ["b", ["F", "C", "B"]]]);
test("Root and nested totals include each row exactly once", () => {
  assert.deepEqual(explore(data, rules, []).branches, [["F", 700], [null, 300]]);
  assert.deepEqual(explore(data, rules, ["F"]).branches, [["C", 700]]);
  assert.deepEqual(explore(data, rules, ["F", "C"]).branches, [["A", 500], ["B", 200]]);
  assert.equal(explore(data, rules, ["F", "C", "A"]).rows.length, 2);
});
test("Missing rules stay separate from a real label and filtered rows stay filtered", () => {
  const copy = new Map(rules).set("b", ["Unclassified", "C", "B"]);
  assert.deepEqual(explore(data, copy, [null]).rows, [data[2]]);
  assert.deepEqual(explore(data.slice(1), copy, ["F"]).branches, [["C", 400]]);
});
