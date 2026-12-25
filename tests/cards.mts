import assert from "node:assert/strict";
import type {TransactionSql} from "postgres";
import {supplierMetrics,priceHistory,itemSpecs} from "../src/db/card-metrics.ts";
import {myOrganizations} from "../src/db/my-organizations.ts";
import {technical} from "../src/db/technical.ts";
import {partners} from "../src/db/partners.ts";
import {review} from "../src/db/supplier-review.ts";
import {directory} from "../src/db/supplier-directory.ts";

// Only used by the local rollback suite.
export async function testCards(tx:TransactionSql,admin:string){
  const [{id:org}]=await tx`insert into peran.organizations(name) values ('Cards 18') returning id`;
  await tx`insert into peran.memberships values (${org},${admin},'admin',true)`;
  const [{id:sid}]=await tx`insert into peran.suppliers(organization_id,code,name) values (${org},'S1','Usinage') returning id`;
  const [{id:item}]=await tx`insert into peran.items(organization_id,code,name) values(${org},'A','Test') returning id`;
  const [{id:site}]=await tx`insert into peran.sites(organization_id,code,name) values(${org},'01','Test') returning id`;
  for(let i=1;i<=2;i++){
  const [{id:po}]=await tx`insert into peran.purchase_orders(organization_id,source_key,order_number,supplier_id,ordered_on,currency) values(${org},'SAP',${String(i)},${sid},${'2026-0'+i+'-02'},'USD') returning id`;
  const [{id:line}]=await tx`insert into peran.purchase_order_lines(organization_id,source_key,order_id,line_no,site_id,item_id,quantity,order_unit,net_amount,source_as_of,erp_fields) values(${org},'SAP',${po},10,${site},${item},10,'EA',${i*100},now(),${JSON.stringify({eur:String(i*90),due:'2026-03-01',open:i===1?'0':'10'})}::jsonb) returning id`;
  if(i===1)await tx`insert into peran.goods_receipts(organization_id,source_key,line_id,document_year,document_number,document_line,posted_on,quantity,unit) values(${org},'SAP',${line},2026,'X',1,'2026-02-01',10,'EA')`;
  }
  await myOrganizations(tx,admin);
  const {documents:[doc]}=await technical(tx,org,{operation:"create",issuer:"Test",code:"D1",title:"Test",kind:"customer",edition:"A",link:"",scope:""});
  assert.equal((await directory(tx,org)).rows[0].articles,1);
  const result=await supplierMetrics(tx,org);
  assert.equal(result.ranking[0].value,270);
  assert.equal(result.delivery.ontime,1);assert.equal(result.delivery.late,1);
  assert.equal((await supplierMetrics(tx,org,"S1")).erp.length,1);
  assert.equal((await priceHistory(tx,org))[1].impact,100);
  assert.equal((await itemSpecs(tx,org,item,{operation:"link",document:doc.id}))[0].linked,true);
  assert.equal((await review(tx,org,"S1",2026)).stats.spend,'270.00');
  const loc=await partners(tx,org,"S1",1,{kind:'location',code:'01',name:'Brest',postcode:'29200',siret:'123456789 00012',account:'401A',latitude:'48',longitude:'-4'});
  assert.equal(loc.savedId,loc.locations[0].id);
  assert.equal(loc.locations[0].siren,'123456789');
  assert.equal(loc.locations[0].account,'401A');
  assert.equal(loc.locations[0].postcode,'29200');
  const contacts=await partners(tx,org,"S1",1,{kind:'contact',name:'TEST',icon:'quality',postcode:'29200'});
  assert.equal(contacts.savedId,contacts.contacts[0].id);
  assert.equal(contacts.contacts[0].icon,'quality');
  await tx`reset role`;
}
