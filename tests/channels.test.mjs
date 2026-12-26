import assert from "node:assert/strict";
import test from "node:test";
import {teamsLink} from "../src/db/partners.ts";
import {locateSite} from "../src/db/geocode.ts";

test("Teams links accept only Microsoft Teams HTTPS destinations",()=>{
  assert.equal(teamsLink(""),null);
  const link="https://teams.microsoft.com/l/chat/0/0?users=a@example.org";
  assert.equal(teamsLink(link),link);
  assert.equal(teamsLink(link.slice(8)),link);
  assert.equal(teamsLink(link.replace("https:", "msteams:")),link);
  assert.equal(teamsLink("a@example.org","chat"),link);
  assert.equal(teamsLink("a@example.org","audio"),link.replace("/chat/","/call/"));
  assert.equal(teamsLink("a@example.org","video"),link.replace("/chat/","/call/")+"&withVideo=true");
  assert.throws(()=>teamsLink("bad","chat"));
  assert.throws(()=>teamsLink(link+"a".repeat(2048)));
  for(const s of ["blob:https://teams.microsoft.com/test","javascript:alert(1)","https://teams.microsoft.com.example.org","https://example.org@teams.microsoft.com"])assert.throws(()=>teamsLink(s));
});
test("manual location sends only address fields and tolerates unavailable results",async()=>{
  const data={city:"Brest",postcode:"29200",account:"private",name:"Vendor"};
  const request=async url=>{
    assert.equal(new URL(url).searchParams.get("q"),"29200, Brest");
    return Response.json({features:[{properties:{postcode:"29200"},geometry:{coordinates:[-4,48]}}]});
  };
  assert.deepEqual(await locateSite(data,request),{longitude:"-4.0000000",latitude:"48.0000000"});
  assert.equal(await locateSite(data,async()=>Response.error()),undefined);
});
