import test from "node:test";
import assert from "node:assert/strict";
import {hiddenSteps} from "../src/app/trail-fit.ts";

test("Window trail reserves the latest step and accounts for the overflow menu",()=>{
  assert.equal(hiddenSteps([],0,48),0);
  assert.equal(hiddenSteps([240],100,48),0);
  assert.equal(hiddenSteps([60,170,210],440,48),0);
  assert.equal(hiddenSteps([60,170,210],428,48),1);
  assert.equal(hiddenSteps([60,170,210],427,48),2);
  assert.equal(hiddenSteps([60,170,210],80,48),2);
});
