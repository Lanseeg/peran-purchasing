import test from "node:test";
import assert from "node:assert/strict";
import {siteImpacts,siteColor} from "../src/app/site-series.ts";

test("PPV keeps signed impacts by site aligned to months and excludes missing references",()=>{
  const results=siteImpacts([
    {site:"D",month:"01",impact:18},{site:"D",month:"01",impact:-3},
    {site:"T",month:"02",impact:-8},{site:"X",month:"02",impact:null}
  ],["01","02"],[{code:"D",name:"Donges"}]);
  assert.deepEqual(results,[
    {id:"D",label:"Donges · D",color:siteColor("D"),values:[15,0]},
    {id:"T",label:"T",color:siteColor("T"),values:[0,-8]}
  ]);
});
