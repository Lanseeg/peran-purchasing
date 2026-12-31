import {spendSettings} from "../src/db/spend-settings.ts";
import {purchasing} from "../src/db/purchasing.ts";
import {saveItem,itemDirectory} from "../src/db/items.ts";
import {savePersonal} from "../src/db/personal.ts";
import {orderBook} from "../src/db/order-book.ts";
import {createSupplier} from "../src/db/create-supplier.ts";
import assert from "node:assert/strict";
import type {TransactionSql} from "postgres";
import {supplierMetrics,priceHistory,itemSpecs} from "../src/db/card-metrics.ts";
import {myOrganizations} from "../src/db/my-organizations.ts";
import {technical} from "../src/db/technical.ts";
import {partners} from "../src/db/partners.ts";
import {review} from "../src/db/supplier-review.ts";
import {directory,editSupplier} from "../src/db/supplier-directory.ts";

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
  assert.equal((await orderBook(tx,{organization:org},{category:"none"},{kind:"supplier",code:"S1"})).lines,2);
  assert.equal((await orderBook(tx,{organization:org},{sub:"missing"},{kind:"item",code:"A"})).lines,0);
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
  const contacts=await partners(tx,org,"S1",1,{kind:'contact',name:'TEST',phone:'+33100000001',extraPhones:['+33200000002'],teams:'https://teams.microsoft.com/l/chat/0/0',icon:'quality',postcode:'29200'});
  assert.deepEqual(contacts.contacts[0].extraPhones,['+33200000002']);
  const edited=await partners(tx,org,"S1",1,{...contacts.contacts[0],operation:'edit',kind:'contact',extraPhones:[]});
  assert.deepEqual(edited.contacts[0].extraPhones,[]);
  assert.equal(edited.contacts[0].phone,'+33100000001');
  assert.equal(contacts.savedId,contacts.contacts[0].id);
  assert.equal(contacts.contacts[0].icon,'quality');
  assert.equal(contacts.contacts[0].teams,'https://teams.microsoft.com/l/chat/0/0');
  await editSupplier(tx,org,{operation:'rename',name:'Test',code:'S1',revision:1,phone:'+33100000000',extraPhones:['+33100000001']});
  assert.deepEqual((await directory(tx,org)).rows.find(r=>r.code==='S1')?.extraPhones,['+33100000001']);
  assert.equal((await directory(tx,org)).rows.find(r=>r.code==='S1')?.phone,'+33100000000');
  await createSupplier(tx,org,{name:'Test B',code:'S2',phone:'+33200000000',extraPhones:['+33200000001']});
  assert.deepEqual((await directory(tx,org)).rows.find(r=>r.code==='S2')?.extraPhones,['+33200000001']);
  assert.equal((await directory(tx,org)).rows.find(r=>r.code==='S2')?.phone,'+33200000000');
  await saveItem(tx,org,{operation:"create",code:"B",name:"Test B",sub:null,notes:null});
  const decision={operation:"qualify",kind:"product",supplier:sid,document:doc.id,item,scope:"Pilot",decision:"pending",starts:"",expires:"",notes:"",evidence:""};
  const library=await technical(tx,org,decision);
  assert.equal(library.links.find(l=>l.document===doc.id)?.item,item);
  assert.equal(library.records[0].item,item);
  const items=(await itemDirectory(tx,org)).rows;
  assert.equal(items.length,2);
  const both=await technical(tx,org,{...decision,item:items[1].id});
  assert.equal(both.records.length,2);
  const revised=await technical(tx,org,{...decision,previous:library.records[0].id,decision:"blocked"});
  assert.equal(revised.records.find(r=>r.revision===2)?.item,item);
  const independent=await technical(tx,org,{...decision,supplier:""});
  const standalone=independent.records.find(r=>r.supplier===null);
  assert.equal(standalone?.item,item);
  const updated=await technical(tx,org,{...decision,previous:standalone!.id,decision:"blocked"});
  assert.equal(updated.records.find(r=>r.supplier===null&&r.revision===2)?.item,item);
  await assert.rejects(technical(tx,org,{...decision,kind:"supplier",supplier:""}),/TECH_INVALID/);
  await savePersonal(tx,org,{kind:"items",codes:["A","B"]});
  assert.equal((await tx`select item_id from peran.favorite_items where organization_id=${org} and user_id=auth.uid()`).length,2);
  await saveItem(tx,org,{operation:"archiveMany",items});
  assert.equal((await itemDirectory(tx,org,{archived:true})).matches,2);
  await tx`reset role`;
  const [{id:family}]=await tx`insert into peran.families(organization_id,name) values(${org},'ERP') returning id`;
  const [{id:category}]=await tx`insert into peran.categories(organization_id,family_id,name) values(${org},${family},'C-EQ') returning id`;
  const [{id:sub}]=await tx`insert into peran.subcategories(organization_id,category_id,name) values(${org},${category},'C-EQ') returning id`;
  const [unmapped]=await tx`update peran.purchase_order_lines set item_id=null,source_item=null
    where organization_id=${org} and net_amount=200 returning id`;
  const access={id:org,role:"buyer"};
  const assign={kind:"lines" as const,ids:[unmapped.id],leaf:family};
  const assigned=await spendSettings(tx,access,"rules",assign);
  const manual=assigned.rules!.find(r=>r.line)!;
  assert.ok(manual.group.includes("SAP"));
  assert.equal(Number((await purchasing(tx,{organization:org},{family,summaryOnly:true},"USD")).totals[0].amount),200);
  assert.equal((await orderBook(tx,{organization:org},{category:"none"},{kind:"supplier",code:"S1"})).lines,1);
  await spendSettings(tx,access,"rules",{...assign,current:[family],leaf:sub});
  const directLines=await purchasing(tx,{organization:org},{sub,withoutItem:true,summaryOnly:true,
    drill:{field:"materialGroup",iso:"USD",page:0}},"USD");
  assert.equal(directLines.details[0].current_branch,sub);
  await spendSettings(tx,access,"rules",{kind:"remove",id:manual.id});
  assert.equal((await orderBook(tx,{organization:org},{category:"none"},{kind:"supplier",code:"S1"})).lines,2);
  await tx`update peran.purchase_order_lines set description='Printer cartridge' where id=${unmapped.id}`;
  const byVendor={kind:"fallback" as const,by:"vendor" as const,line:unmapped.id,leaf:family,phrase:""};
  const estimate=await spendSettings(tx,access,"rules",byVendor);
  assert.equal(estimate.preview!.matches,2);
  await spendSettings(tx,access,"rules",{...byVendor,confirm:estimate.preview!.signature});
  const byText={...byVendor,by:"text" as const,leaf:sub,phrase:"PRINTER"};
  const overlap=await spendSettings(tx,access,"rules",byText);
  assert.equal(overlap.preview!.replaced,1);
  const applied=await spendSettings(tx,access,"rules",{...byText,confirm:overlap.preview!.signature});
  const filtered=await purchasing(tx,{organization:org},{family,summaryOnly:true,
    drill:{field:"vendor",page:0,iso:"USD",sort:"amount",desc:true,search:"Cartridge"}},"USD");
  assert.equal(filtered.details.length,1);
  assert.equal(filtered.details[0].line_id,unmapped.id);
  assert.equal(Number(filtered.totals[0].amount),200);
  for(const rule of applied.rules!.filter(r=>r.vendor||r.text))await spendSettings(tx,access,"rules",{kind:"remove",id:rule.id});
  await tx`insert into peran.classification_rules(organization_id,source_profile,source_label,subcategory_id)
    values(${org},'spend:material:uncoded:SAP','C-EQ',${sub})`;
  await tx`update peran.purchase_order_lines set item_id=null,source_item=null,description='Software rental',erp_fields='{"materialGroup":"C-EQ"}'
    where organization_id=${org} and net_amount=200`;
  const drill={iso:"USD",field:"description",page:0};
  const analysis=await purchasing(tx,{organization:org},{withoutItem:true,rank:"item",drill,summaryOnly:true},"USD");
  assert.equal(analysis.groups.length,1);
  assert.equal(analysis.groups[0].value,"Software rental");
  assert.equal(Number(analysis.totals[0].amount),200);
  assert.equal(analysis.details.length,1);
  const selected=await purchasing(tx,{organization:org},{family,summaryOnly:true,drill:{...drill,value:"Software rental"}},"USD");
  assert.deepEqual(selected.suppliers.map(r=>[r.code,r.orders,+r.amount]),[["S1",1,200]]);
  assert.deepEqual(selected.history.map(r=>[r.month,r.orders,+r.amount]),[["2026-02",1,200]]);
  const empty=await purchasing(tx,{organization:org},{drill:{...drill,value:"missing"}},"USD");
  assert.equal(empty.history.length+empty.suppliers.length,0);
  assert.equal((await orderBook(tx,{organization:org},{withoutItem:true})).lines,1);
  for(const scope of [{family},{scopeCategory:category}]){
    const timeline=await purchasing(tx,{organization:org},{...scope,timeline:true},"USD");
    assert.equal(timeline.kind,"category");
    assert.deepEqual(timeline.history.map(r=>[r.month,+r.amount]),[["2026-02",200]]);
    assert.equal(+timeline.totals[0].amount,200);
    assert.deepEqual(timeline.categoryHistory.map(r=>[r.category,r.month,+r.amount]),[[category,"2026-02",200]]);
  }
  const portfolio=await purchasing(tx,{organization:org},{timeline:true,rank:"supplier"},"USD");
  assert.deepEqual(portfolio.categoryHistory.map(r=>[r.category,+r.amount]),[["none",100],[category,200]]);
  const familySpend=await purchasing(tx,{organization:org},{family,summaryOnly:true,drill},"USD");
  assert.equal(Number(familySpend.totals[0].amount),200);
  assert.equal(familySpend.rows.length,0);
  assert.equal(familySpend.groups[0].withoutItem,1);
  assert.equal((await purchasing(tx,{organization:org},{family,summaryOnly:true},"GBP")).totals[0].currency,"USD");
  for(const filter of [{family},{category},{sub}])
    assert.equal((await orderBook(tx,{organization:org},filter)).lines,1);
  assert.equal((await orderBook(tx,{organization:org},{family:"missing"})).lines,0);
  // Only February lacks an exported EUR amount. Keep January at 90 EUR.
  const consolidated=()=>purchasing(tx,{organization:org},{basis:"erp",timeline:true,year:2026});
  assert.equal((await consolidated()).totals[0].gaps,"USD · 2026");
  await tx`insert into peran.fx_settings(organization_id,base_currency) values (${org},'EUR') on conflict do nothing`;
  await tx`insert into peran.fx_rates(organization_id,base_currency,quote_currency,kind,period_start,units_per_base)
    values (${org},'EUR','USD','budget','2026-01-01',1.25)`;
  const mixed=await consolidated();
  assert.deepEqual(mixed.history.map(r=>+r.amount),[90,160]);
  assert.equal(+mixed.totals[0].amount,250);
  assert.equal(mixed.totals[0].fallback,false);
  const book=await orderBook(tx,{organization:org},{valuation:"erp"});
  assert.equal(Number(book.values.find(v=>v.converted)?.amount),250);
  assert.equal(Number((await purchasing(tx,{organization:org},{basis:"budget"})).totals[0].amount),240);
}
