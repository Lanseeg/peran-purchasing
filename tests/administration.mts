import assert from "node:assert/strict";
import type {TransactionSql} from "postgres";
import {administer} from "../src/db/administration.ts";
import {itemDirectory} from "../src/db/items.ts";
import {directory} from "../src/db/supplier-directory.ts";
import {myOrganizations} from "../src/db/my-organizations.ts";

// Run only in the disposable local database with the mock auth.users table.
export async function testAdministration(tx:TransactionSql,org:string,admin:string){
  const [person]=await tx`insert into auth.users(id,email) values(gen_random_uuid(),'team@example.invalid') returning id`;
  const add={kind:"add",email:"Team@example.invalid",role:"buyer"} as const;
  const previous={role:"buyer",active:true} as const;
  const suspend={kind:"update",id:person.id,previous,role:"viewer",active:false} as const;
  await assert.rejects(administer(tx,org,person.id),/DENIED/);
  await assert.rejects(administer(tx,org,admin,add),/ADMIN_ACCOUNT/);
  await tx`update auth.users set email_confirmed_at=now() where id=${person.id}`;
  await assert.rejects(administer(tx,org,admin,add,()=>false),/ADMIN_ACCOUNT/);
  await administer(tx,org,admin,add);
  await assert.rejects(administer(tx,org,admin,add),/ADMIN_STALE/);
  await assert.rejects(administer(tx,org,person.id,{kind:"create",name:"No"}),/DENIED/);
  await assert.rejects(administer(tx,org,admin,{...suspend,id:admin,previous:{role:"admin",active:true}}),/ADMIN_INVALID/);
  const {created}=await administer(tx,org,admin,{kind:"create",name:"Team test"});
  assert.ok(created);
  await assert.rejects(administer(tx,created,admin,suspend),/ADMIN_STALE/);
  const other=await administer(tx,created,admin,{kind:"rename",name:"Team 2",previous:"Team test"});
  assert.equal(other.members?.length,1);
  assert.equal(other.name,"Team 2");
  await administer(tx,org,admin,suspend);
  await assert.rejects(administer(tx,org,admin,suspend),/ADMIN_STALE/);
  assert.equal((await myOrganizations(tx,person.id)).length,0);
  await tx`reset role`;
  await administer(tx,org,admin,{...suspend,active:true,previous:{role:"viewer",active:false}});
  await assert.rejects(administer(tx,org,person.id),/DENIED/);
  const visible=await myOrganizations(tx,person.id);
  assert.deepEqual(visible.map(o=>[o.id,o.role]),[[org,"viewer"]]);
  await tx`reset role`;
  for(const name of ["items","suppliers"]){
    await tx`insert into ${tx("peran."+name)}(organization_id,code,name)
      select ${created},'TEST-'||n,'Test '||n from generate_series(1,63) n`;
  }
  await myOrganizations(tx,admin);
  for(const read of [directory,itemDirectory]){
    const codes:string[]=[];
    for(const page of [1,2,3]){
      const result:{rows:{code:string}[]}=await read(tx,created,{page,query:"TEST-"});
      assert.equal(result.rows.length,page===3?13:25);
      codes.push(...result.rows.map(r=>r.code));
    }
    assert.equal(new Set(codes).size,63);
    assert.equal((await read(tx,created,{query:"TEST-63"})).matches,1);
  }
  await tx`reset role`;
  console.log("OK · admin, suspension, tenant isolation and 63 unique records per directory");
}
