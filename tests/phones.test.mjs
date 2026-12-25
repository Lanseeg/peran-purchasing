import assert from "node:assert/strict";
import test from "node:test";
import {withPrefix,phonesOf} from "../src/app/phone-numbers.ts";
import {additionalPhones} from "../src/db/extra-phones.ts";
test("typed and selected dial codes accept a national trunk prefix",()=>{
  for(const code of ["33","0033","+33","+33 FR"])assert.equal(withPrefix("01 23 45 67 89",code),"+33123456789");
  assert.equal(withPrefix("+441234567890","33"),"+441234567890");
  assert.equal(withPrefix("","33"),"");
});
test("preserves primary and validates extra phone numbers",()=>{
  assert.deepEqual(phonesOf({phone:"01",extraPhones:["02","03"]}),["01","02","03"]);
  assert.deepEqual(phonesOf({phone:"01"}),["01"]);
  assert.deepEqual(additionalPhones([]),[]);
  for(const bad of ["123",[{}],[""],["1\n2"],["1".repeat(51)]])assert.throws(()=>additionalPhones(bad));
});
