import test from "node:test";
import assert from "node:assert/strict";
import {access,allowed,mode,readJson} from "../src/db/workspace-access.ts";
const host="peran-purchasing.vercel.app";
const uid="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const env={NODE_ENV:"production",VERCEL_ENV:"production",PERAN_APP_ORIGIN:"https://"+host,PERAN_BETA_USERS:uid};
const headers=(extra={})=>new Headers({host,origin:env.PERAN_APP_ORIGIN,"content-type":"application/json",...extra});

test("production requires the canonical domain and an explicit, valid list",()=>{
  assert.equal(access(env,headers()),"hosted");
  for(const override of [{VERCEL_ENV:"preview"},{VERCEL_ENV:undefined},{PERAN_APP_ORIGIN:""},{PERAN_BETA_USERS:""},{PERAN_BETA_USERS:uid+",*"}])
    assert.equal(access({...env,...override},headers()),404);
  assert.equal(access(env,headers({host:"alias.vercel.app"})),404);
  assert.equal(allowed(env,uid),true);
  assert.equal(allowed(env,uid.replaceAll("a","b")),false);
});
test("reject cross-origin or non-JSON posts",()=>{
  for(const extra of [{origin:""},{origin:"http://"+host},{"sec-fetch-site":"cross-site"},{"content-type":"text/plain"}])
    assert.equal(access(env,headers(extra)),403);
});
test("development stays on loopback",()=>{
  const dev={NODE_ENV:"development"};
  assert.equal(access(dev,headers({host:"localhost:3000",origin:"http://localhost:3000"})),"local");
  assert.equal(mode(dev,"127.0.0.1:3000"),"local");
  assert.equal(mode(dev,"localhost.example.org"),null);
  assert.equal(mode(env,"localhost:3000"),null);
});
test("JSON budget counts UTF-8 bytes even without Content-Length",async()=>{
  const request=body=>new Request("https://"+host,{method:"POST",body});
  const body='{"x":"€"}';
  const size=Buffer.byteLength(body);
  assert.deepEqual(await readJson(request(body),size),{x:"€"});
  await assert.rejects(readJson(request(body),size-1),RangeError);
  await assert.rejects(readJson(request("[]"),size),SyntaxError);
});
