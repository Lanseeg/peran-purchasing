import test from "node:test";
import assert from "node:assert/strict";
import {renameSiteProfiles} from "../src/db/profile-library.ts";

function head(site,archived=false){
  return {source_key:"PRIMAVERA:PT",report:"orders",revision:2,variant:JSON.stringify([site,"ECF"]),
    column_map:{schema:"peran-profile-1",archived,profile:{site,variant:"ECF",header:1,version:2}}};
}
for(const archived of [false,true])test("Site change preserves profile history and archive status "+archived,async()=>{
  const heads=[head("PT01",archived),head("*"),head("ES")],saved=[];
  const tx=async(sql,...values)=>{
    if(sql[0].includes("select distinct"))return heads;
    assert.equal(values[0],"org");
    assert.equal(values.at(-1),"admin");
    saved.push(JSON.parse(values.at(-2)));
    return [{id:"id"}];
  };
  await renameSiteProfiles(tx,"org","admin","PT01","PT02");
  assert.deepEqual(saved.map(p=>[p.profile.site,p.profile.version,p.archived,p.deleted]),
    [["PT02",1,archived,false],["PT01",3,true,true]]);
  assert.equal(heads[0].column_map.profile.site,"PT01");
});
test("A conflicting site template is never replaced",async()=>{
  const tx=async()=>[head("PT01"),head("PT02")];
  await assert.rejects(renameSiteProfiles(tx,"org","admin","PT01","PT02"),/ADMIN_SITE_CODE/);
});
