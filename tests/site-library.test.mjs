import test from "node:test";
import assert from "node:assert/strict";
import {profileLibrary} from "../src/db/profile-library.ts";
import {administer} from "../src/db/administration.ts";
import {saveSegment} from "../src/db/segments.ts";

const org={id:"10000000-1111-1111-1111-111111111111",role:"buyer"};
const profile={source:"SAP:100",site:"C64",kind:"items",header:1,headers:["Article"],map:["item"],version:1,
  itemScope:"shared",vendorScope:"",formats:{decimal:"",calendar:""},variant:"Turballe"};

test("Model lifecycle keeps immutable revisions and permits reuse after deletion",async()=>{
  const rows=[];
  const tx=async (sql,...v)=>{
    const q=sql.join("?");
    if(q.includes("insert into peran.import_profiles")){
      const [,source_key,report,variant,revision,,,]=v;
      rows.unshift({id:String(rows.length+1),source_key,report,variant,revision,column_map:JSON.parse(v[6]),created_at:new Date()});
      return [rows[0]];
    }
    if(q.includes("from peran.sites"))return [];
    if(q.includes("limit 1"))return rows.filter(r=>r.variant===v[3]).slice(0,1);
    if(q.includes("distinct on"))return rows.filter((r,i)=>rows.findIndex(x=>x.variant===r.variant)===i);
    return rows;
  };
  const save=()=>profileLibrary(tx,org,{action:"save",profile});
  const bulk=(op,ids,name)=>profileLibrary(tx,org,{action:"bulk",op,ids,name});
  await save();
  await assert.rejects(bulk("delete",["1"]),/INVALID_ENTRY/);
  const renamed=await bulk("rename",["1"],"ME80FN");
  assert.deepEqual(renamed.history.map(h=>h.variant),["ME80FN"]);
  await assert.rejects(bulk("archive",["1"]),/PROFILE_CONFLICT/);
  const fresh=await save();
  assert.equal(fresh.history.length,2);
  const archive=await bulk("archive",fresh.history.map(h=>h.id));
  const result=await bulk("delete",archive.history.filter(h=>h.archived).map(h=>h.id));
  assert.equal(result.history.length,0);
  assert.equal(rows.at(-1).column_map.profile.variant,"Turballe");
});
test("Viewer cannot archive, buyer cannot attach an unrelated user to a site",async()=>{
  await assert.rejects(profileLibrary(null,{...org,role:"viewer"},{action:"bulk",op:"archive",ids:["1"]}),/DENIED/);
  await assert.rejects(administer(async()=>[],org.id,"actor",{kind:"plant"}),/DENIED/);
  await assert.rejects(administer(async q=>q.join("").includes("organizations")?[{name:"A"}]:[],org.id,"admin",
    {kind:"plant",plant:{code:"C64",name:"La Turballe",details:{buyers:[org.id]}}}),/ADMIN_INVALID/);
});
test("A move fails if the destination isn't active in this organization",async()=>{
  await assert.rejects(saveSegment(async()=>[],org.id,{operation:"move",id:org.id,revision:1,level:"category",name:"ABC",parent:org.id}),/INVALID_SEGMENT/);
});

test("ERP choices combine template and order history within one organization",async()=>{
  const tx=async(sql,...values)=>{
    assert.equal(values[0],org.id);
    const q=sql.join("?");
    if(q.includes("from peran.sites"))return [];
    if(q.includes("from peran.purchase_orders"))return [{source_key:"BRITT:01"},{source_key:"SAP:100"}];
    if(q.includes("from peran.import_profiles"))return [profile,{...profile,source:"SAGE:01"}].map((p,i)=>({
      source_key:p.source,report:p.kind,variant:p.variant,column_map:{profile:p,archived:i===1},created_at:new Date()
    }));
    assert.fail(q);
  };
  assert.deepEqual((await profileLibrary(tx,org)).sources,["BRITT:01","SAGE:01","SAP:100"]);
});
