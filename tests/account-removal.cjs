// Optional integration test. Run from repository root with @electric-sql/pglite
// on NODE_PATH: node --experimental-strip-types tests/account-removal.cjs
// No connection string. Fixtures and migrations only run in memory.
const {PGlite}=require("@electric-sql/pglite");
const assert=require("node:assert/strict");
(async()=>{
const db=new PGlite();
// Minimal tagged query adapter for this suite. Only identifiers are inlined.
function tx(strings,...args){
  if(!strings.raw)return {identifier:'"'+strings.replaceAll('"','""')+'"'};
  const params=[];
  const sql=strings.reduce((query,part,index)=>{
    const value=args[index-1];
    return query+(value?.identifier??'$'+params.push(value))+part;
  });
  return db.query(sql,params).then(result=>result.rows);
}
const [org,actor,f,s]=Array.from({length:4},()=>crypto.randomUUID());
const {deletionPlan,removeAccount,removeOrganization}=require('../src/db/account-removal.ts');
const fs=require('fs');
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql as $$select null::uuid$$;");
for(let file of fs.readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort()){
 try{await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'))}catch(e){console.log(file);throw e}
}
console.log("schema OK");
await db.exec("set search_path to peran,public");
await tx`insert into auth.users values(${actor},'a@test'),(${s},'second@test')`;
await tx`insert into organizations(id,name) values(${org},'Test'),(${f},'Retain')`;
await tx`insert into memberships values(${org},${actor},'admin',true),(${f},${actor},'admin',true),(${f},${s},'buyer',true)`;
const plan=await deletionPlan(tx,actor);
assert.equal(plan.length,2);
assert.equal(plan.find(row=>row.id===org).alone,true);
assert.equal(plan.find(row=>row.id===f).alone,false);
await assert.rejects(removeAccount(tx,actor,'a@test'),/LAST_ADMIN/);
await assert.rejects(removeOrganization(tx,actor,f,'Retain'),/DENIED/);
await assert.rejects(removeOrganization(tx,s,org,'Test'),/DENIED/);
await assert.rejects(removeOrganization(tx,actor,org,'wrong'),/DENIED/);
await tx`insert into technical_documents(organization_id,kind,issuer,code,edition,title,scope,link,created_by) values(${f},'customer','Company','X','A','title','','',${actor})`;
await tx`insert into fx_settings values(${org},'EUR')`;
await tx`insert into families(organization_id,name) values(${org},'First')`;
await db.exec('begin isolation level serializable');
await removeOrganization(tx,actor,org,'Test');
await db.exec('commit');
assert.equal((await tx`select * from organizations where id=${org}`).length,0);
assert.equal((await tx`select * from auth.users`).length,2);
await tx`update memberships set role='admin' where user_id=${s}`;
await db.exec('begin isolation level serializable');
await removeAccount(tx,actor,"a@test");
await db.exec('commit');
assert.equal((await tx`select * from technical_documents where organization_id=${f}`)[0].created_by,null);
assert.equal((await tx`select * from memberships where organization_id=${f}`).length,1);
assert.equal((await tx`select * from auth.users`)[0].id,s);
console.log("sole admin, shared admin, ownership and cascades OK");await db.close()
})().catch(e=>{console.log(e.message,e.stack.slice(0,200));process.exit(1)})
