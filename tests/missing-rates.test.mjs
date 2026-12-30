import test from "node:test";
import assert from "node:assert/strict";
import {missingRates} from "../src/app/missing-rates.ts";

test("distinguish missing ERP supplements from budget-only rates by year",()=>{
  const usd={currency:"USD",year:2025},chf={currency:"CHF",year:2026};
  const rows=[{...usd,needsEur:true},{...chf,needsEur:false}];
  assert.deepEqual(missingRates(rows,[],"EUR"),{eur:[usd],budget:[chf]});
  assert.deepEqual(missingRates(rows,[usd,chf],"EUR"),{eur:[],budget:[]});
  assert.deepEqual(missingRates(rows,[chf],"USD"),{eur:[usd],budget:[{currency:"USD",year:2026}]});
  assert.deepEqual(missingRates([{...usd,needsEur:false}],[],"USD"),{eur:[],budget:[]});
});
