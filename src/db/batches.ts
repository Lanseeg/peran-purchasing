import {mapped} from "../imports/models.ts";
import {repeatsCategory} from "../imports/category-path.ts";
import {createHash,randomUUID} from "node:crypto";
import type {TransactionSql} from "postgres";
import {prepare,type InputRow} from "../imports/batch.ts";
import type {Profile} from "../imports/models.ts";
import {manualPrefix,automaticPrefix} from "./spend-rules.ts";

type Tx=TransactionSql;
type Table="classification_rules"|"families"|"categories"|"subcategories"|"supplier_erp"|"sites"|"items"|"suppliers"|"erp_links"|"purchase_orders"|"purchase_order_lines"|"goods_receipts"|"open_positions";
type Values=Record<string,string|number|boolean|null|Record<string,string>>;
type Mutation={table:Table;id:string;before:string|null;values:Values};
type Event={id:string;table:Table;before:string|null;after:string};
type Choice=Record<string,string>;
export type Batch={autoClassify?:boolean;bootstrap?:boolean;profile:string;rows:InputRow[];stamp:string;choices:Choice;confirm?:string};
type Note={details?:{field:string;before:string|null;after:string|null}[];n:number;kind:string;label:string;before?:string;after?:string};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const key=(...v:unknown[])=>JSON.stringify(v);
const micro=(raw:string)=>{
  const [whole,part=""]=raw.replace(/^-/,"").split(".");
  return BigInt(whole+part.padEnd(6,"0"))*(raw.startsWith("-")?BigInt(-1):BigInt(1));
};
function money(n:bigint){
  const s=String(n<BigInt(0)?-n:n).padStart(7,"0");
  return (n<BigInt(0)?"-":"")+s.slice(0,-6)+"."+s.slice(-6);
}
const invalid=(why="invalid"):never=>{throw Error(why);};
const attributes=["siren","siret","street","postcode","city","country","phone","email","vat","terms","incoterm","industry"] as const;
const columns:Partial<Record<Table,string[]>>={
  purchase_order_lines:["quantity","net_amount","net_price","price_unit","price_uom","source_as_of","department_code","item_id","is_deleted","erp_fields"],
  supplier_erp:[...attributes,"observed_at"],
  open_positions:["remaining","due","observed_at"]
};
// Only a server-owned transaction can reach these tables. Never accept table names or SQL from a request.
async function execute(tx:Tx,org:string,changes:Mutation[]){
  const events:Event[]=[];
  // Parent rows must exist before children, even when discovered later in the file.
  const order:Table[]=["sites","families","categories","subcategories","items","suppliers","erp_links","supplier_erp","purchase_orders","purchase_order_lines","open_positions","goods_receipts","classification_rules"];
  for(const table of order){
    const target=tx("peran."+table);
    for(const updating of [false,true]){
      const group=changes.filter(c=>c.table===table && Boolean(c.before)===updating);
      if(!group.length) continue;
      const keys=Object.keys(group[0].values);
      const data=JSON.stringify(group.map(c=>({id:c.id,organization_id:org,...c.values})));
      const records=tx`jsonb_populate_recordset(null::${target},${data}::text::jsonb) d`;
      const updated=updating ? await tx`
        update ${target} t set (${tx.unsafe(columns[table]!.join(","))})=row(${tx.unsafe(columns[table]!.map(k=>"d."+k).join(","))})
        from ${records} where t.organization_id=${org} and t.id=d.id
        returning t.id,to_jsonb(t)::text as snapshot`
        :await tx`insert into ${target} as t (${tx(["id","organization_id",...keys])})
          select ${tx(["id","organization_id",...keys])} from ${records}
          returning t.id,to_jsonb(t)::text as snapshot`;
      if(updated.length!==group.length) invalid("stale");
      const snapshots=new Map(updated.map(r=>[r.id,r.snapshot]));
      for(const c of group) events.push({table,id:c.id,before:c.before,after:snapshots.get(c.id)});
    }
  }
  return events;
}

export async function history(tx:Tx,org:string){
  return tx`select r.id,r.status,r.created_at,p.report,p.source_key,p.revision,
    p.column_map->'profile'->>'variant' as name,p.column_map->'profile'->>'site' as site,
    j.summary,j.reversed_at from peran.import_journal j join peran.import_runs r
      on r.id=j.run_id and r.organization_id=j.organization_id
    join peran.import_profiles p on p.organization_id=r.organization_id and p.id=r.profile_id
    where j.organization_id=${org} order by r.created_at desc limit 100`;
}
async function undo(tx:Tx,org:string,user:string,id:string){
  const [batch]=await tx`select j.run_id,j.changes from peran.import_journal j
    join peran.import_runs r on r.id=j.run_id and r.organization_id=j.organization_id
    where j.organization_id=${org} and r.status='applied' and j.reversed_at is null
    order by r.created_at desc limit 1 for update`;
  if(!batch || batch.run_id!==id) invalid("stale");
  const events:Event[]=batch.changes;
  for(const table of [...new Set(events.map(e=>e.table))].reverse()){
    const target=tx("peran."+table);
    const all=events.filter(e=>e.table===table);
    if(table==="items"||table==="suppliers"){
      const fav=table==="items"?tx`peran.favorite_items`:tx`peran.favorite_suppliers`;
      if((await tx`select 1 from ${fav} where organization_id=${org}
        and ${tx(table==="items"?"item_id":"supplier_id")}=any(${all.map(e=>e.id)}::uuid[]) limit 1`).length) invalid("linked");
    }
    // Compare old journal entries using the defaults introduced by 12B.
    if(table==="sites"&&(await tx`select 1 from peran.site_details where organization_id=${org}
      and site_id=any(${all.map(e=>e.id)}::uuid[]) limit 1`).length)invalid("linked");
    const extra=table==="sites"?tx`'{"archived":false,"latitude":null,"longitude":null}'::jsonb`:table==="items"?tx`'{"archived":false}'::jsonb`:
      table==="supplier_erp"?tx`\'{"siren":null,"siret":null}\'::jsonb`:
      table==="purchase_order_lines"?tx`'{"erp_fields":{}}'::jsonb`:tx`'{}'::jsonb`;
    const match=tx`jsonb_to_recordset(${JSON.stringify(all)}::text::jsonb) e(id uuid,before text,after text)`;
    const deleted=await tx`delete from ${target} t using ${match}
      where t.organization_id=${org} and t.id=e.id and e.before is null and to_jsonb(t)=(${extra} || e.after::jsonb) returning t.id`;
    const cols=columns[table];
    const restored=cols?await tx`update ${target} t set (${tx.unsafe(cols.join(","))})=row(${tx.unsafe(cols.map(k=>"d."+k).join(","))})
      from ${match} cross join lateral jsonb_populate_record(null::${target},${extra} || e.before::jsonb) d
      where t.organization_id=${org} and t.id=e.id and e.before is not null and to_jsonb(t)=(${extra} || e.after::jsonb) returning t.id`:[];
    if(deleted.length+restored.length!==all.length) invalid("stale");
  }
  await tx`update peran.import_journal set reversed_at=now(),reversed_by=${user} where organization_id=${org} and run_id=${id}`;
  await tx`update peran.import_runs set status='cancelled',applied_by=null,applied_at=null where organization_id=${org} and id=${id}`;
}
export async function runBatch(tx:Tx,org:string,user:string,request:{undo?:string;batch?:Batch}){
  const [member]=await tx`select role from peran.memberships where organization_id=${org} and user_id=${user}
    and active and role in ('admin','buyer') for share`;
  if(!member || org==="dd08d32b-78fb-4666-a68d-5b63a633c701") invalid("DENIED");
  if(request.undo || request.batch?.confirm){
    await tx`select id from peran.organizations where id=${org} for update`;
  }
  if(request.undo){
    if(member.role!=="admin") invalid("DENIED");
    await undo(tx,org,user,request.undo);
  }
  if(!request.batch) return {runs:await history(tx,org),admin:member.role==="admin"};
  const input=request.batch;
  const [model]=await tx`select p.* from peran.import_profiles p where p.organization_id=${org}
    and p.id=${input.profile} and p.column_map->>'schema'='peran-profile-1'
    and not exists(select from peran.import_profiles q where q.organization_id=p.organization_id
      and q.source_key=p.source_key and q.variant=p.variant and q.report=p.report and q.locale=p.locale and q.revision>p.revision)`;
  if(!model || model.column_map.archived) invalid("stale");
  const p:Profile=model.column_map.profile;
  const source=model.source_key;
  const stamp=new Date(input.stamp);
  if(!Number.isFinite(+stamp)||+stamp>Date.now()+60000) invalid("stamp");
  const {entries,duplicates,issues}=prepare(input.rows,p);
  const changes:Mutation[]=[],notes:Note[]=[],suggestions:{n:number;label:string;options:string[]}[]=[];
  const issue=(n:number,reason:string,field?:string)=>issues.push({n,reason,field});
  const create=(table:Table,values:Values)=>{
    const id=randomUUID();changes.push({table,id,before:null,values});return id;
  };
  const multi=p.kind==="orders" && p.site==="*";
  const bootstrap=p.kind==="orders" && input.bootstrap===true;
  const autoClassify=input.autoClassify===true;
  if(autoClassify && (p.kind!=="orders" || !mapped(p.map,"item") || !p.map.includes("materialGroup"))) invalid("layout");
  const plants=await tx`select id,code,archived from peran.sites where organization_id=${org}`;
  const sites=new Map(plants.map(s=>[s.code,s.id]));
  const retired=new Set(plants.filter(s=>s.archived).map(s=>s.code));
  for(const {n,v} of entries)if(retired.has(multi?v.site:p.site))issue(n,"plantArchived");
  function ensureSite(code:string){
    if(!sites.has(code))sites.set(code,create("sites",{code,name:code}));
    return sites.get(code)!;
  }
  const site=sites.has(p.site);
  let siteId=multi?null:ensureSite(p.site);
  let siteCode=p.site;
  const vendors=await tx`select id,code,name,archived from peran.suppliers where organization_id=${org}`;
  const items=await tx`select id,code,name,archived from peran.items where organization_id=${org}`;
  const links=await tx`select * from peran.erp_links where organization_id=${org} and source_key=${source}`;
  const catalog=new Map([...vendors.map(s=>[key("suppliers",s.code),s] as const),...items.map(i=>[key("items",i.code),i] as const)]);
  const alias=new Map(links.map(l=>[key(l.site_id,l.kind,l.external_code),l.item_id??l.supplier_id]));
  const scoped=(kind:string)=> (kind==="items"?p.itemScope:p.vendorScope)==="local";
  function resolve(kind:string,code:string){
    return scoped(kind)?alias.get(key(siteId,kind,code)):catalog.get(key(kind,code))?.id;
  }
  const numbers=entries.map(e=>e.v.order??"");
  const orders=await tx`select * from peran.purchase_orders where organization_id=${org}
    and source_key=${source} and order_number=any(${numbers}::text[])`;
  const byOrder=new Map(orders.map(o=>[o.order_number,o]));
  const lines=await tx`select l.*,to_jsonb(l)::text snapshot from peran.purchase_order_lines l where organization_id=${org}
    and source_key=${source} and order_id=any(${orders.map(o=>o.id)}::uuid[])`;
  const byLine=new Map(lines.map(l=>[key(l.order_id,l.line_no),l]));
  const moves=p.kind==="receipts"?await tx`select * from peran.goods_receipts where organization_id=${org}
    and source_key=${source} and document_number=any(${entries.map(e=>e.v.receipt??"")}::text[])`:[];
  const receipts=new Map(moves.map(m=>[key(String(m.document_year),m.document_number,String(m.document_line)),m]));
  const positions=p.kind==="book"?await tx`select b.*,to_jsonb(b)::text snapshot from peran.open_positions b
    where organization_id=${org} and line_id=any(${lines.map(l=>l.id)}::uuid[])`:[];
  const open=new Map(positions.map(b=>[b.line_id,b]));
  const rules=await tx`select m.site_id,m.label,m.supplier_id,i.code from peran.item_matches m join peran.items i
    on i.organization_id=m.organization_id and i.id=m.item_id where m.organization_id=${org}
    and m.source_key=${source} and m.remembered and not i.archived`;
  const spend=new Map<string,bigint>();
  const archived=new Set([...vendors,...items].filter(v=>v.archived).map(v=>v.id));
  const codes=new Map(items.filter(i=>!i.archived).map(i=>[i.code.toUpperCase(),i.code]));
  const day=(date:Date|string)=>new Date(date).toISOString().slice(0,10);
  const badRows=new Set(issues.map(i=>i.n));
  const imported=p.kind==="suppliers" && attributes.some(k=>p.map.includes(k)) ?
    await tx`select e.*,to_jsonb(e)::text snapshot from peran.supplier_erp e where organization_id=${org}
      and site_id=${siteId} and source_key=${source} and external_code=any(${entries.map(e=>e.v.vendor??"")}::text[])` : [];
  const previous=new Map(imported.map(e=>[e.external_code,e]));
  function enrich(entry:typeof entries[number],supplier_id:string){
    const {n,v}=entry;
    if(p.kind!=="suppliers" || !attributes.some(k=>v[k])) return;
    const prior=previous.get(v.vendor);
    const values:Values={observed_at:stamp.toISOString()};
    for(const k of attributes) values[k]=v[k]??prior?.[k]??null;
    if(values.siren&&values.siret&&!String(values.siret).startsWith(String(values.siren))){issue(n,"conflict");return;}
    const changed=attributes.filter(k=>values[k]!== (prior?.[k]??null));
    if(!changed.length) return;
    const note=notes[notes.length-1];
    if(prior){
      if(prior.supplier_id!==supplier_id || +new Date(prior.observed_at)>=+stamp){issue(n,"stale");return;}
      changes.push({id:prior.id,table:"supplier_erp",before:prior.snapshot,values});

    }else create("supplier_erp",{supplier_id,source_key:source,site_id:siteId,external_code:v.vendor!,...values});
    if(note.kind==="same") note.kind="update";
    note.details=changed.map(field=>({field,before:prior?.[field]??null,after:v[field]??null}));
  }
  const nodes=bootstrap || autoClassify ? await tx`
    select 'families' kind,id,null::uuid parent,name,archived from peran.families where organization_id=${org}
    union all select 'categories',id,family_id,name,archived from peran.categories where organization_id=${org}
    union all select 'subcategories',id,category_id,name,archived from peran.subcategories where organization_id=${org}` : [];
  // Import journals retain the original identifiers even after a display name changes.
  // Read only classification events from applied runs of this ERP in this organisation.
  const origins=nodes.length ? await tx`
    select e->>'id' id,(e->>'after')::jsonb->>'name' as original,
      coalesce((e->>'after')::jsonb->>'family_id',(e->>'after')::jsonb->>'category_id') original_parent
    from peran.import_journal j join peran.import_runs r
      on r.organization_id=j.organization_id and r.id=j.run_id
    cross join lateral jsonb_array_elements(j.changes) e
    where j.organization_id=${org} and r.source_key=${source}
      and r.status='applied' and j.reversed_at is null
      and e->>'table' in ('families','categories','subcategories')
      and e->>'before' is null` : [];
  const originParent=new Map(origins.map(r=>[r.id,r.original_parent]));
  const original=new Map(origins.map(r=>[r.id,r.original as string]));
  const paths=new Map<string,string>();
  const pathKey=(table:string,parent:string|null,name:string)=>
    key(table,parent,table==="categories"?name.split(" · ")[0]:name);
  const collisions=new Set<string>();
  for(const node of nodes){
    const name=original.get(node.id)??node.name;
    const k=pathKey(node.kind,originParent.get(node.id)??node.parent,name);
    if(paths.has(k))collisions.add(k);
    paths.set(k,node.id);
  }
  const inactive=new Set(nodes.filter(r=>r.archived).map(r=>r.id));
  const created=new Map<string,string>();
  const names=new Map(nodes.map(r=>[r.id,r.name as string]));
  const repeatedGroups=new Set<string>();
  function groupFor(v:typeof entries[number]["v"],n:number,labels?:string[]){
    let parent:string|null=null;
    if(v.materialGroup){
      for(const [table,name] of [["families","ERP · "+source],["categories",v.materialGroup+ (v.groupName?" · "+v.groupName:"")],["subcategories",v.materialGroup]] as const){
        const path=pathKey(table,parent,name);
        if(collisions.has(path)){issue(n,"catalog");return null;}
        if(name.length>200){issue(n,"catalog");return null;}
        const values:Values={name};
        if(table==="categories")values.family_id=parent;
        if(table==="subcategories")values.category_id=parent;
        if(!paths.has(path)) paths.set(path,create(table,values));
        parent=paths.get(path)!;
        if(!names.has(parent))names.set(parent,name);
        if(table==="subcategories" && repeatsCategory(names.get(String(values.category_id))??"",names.get(parent)!))
          repeatedGroups.add(v.materialGroup);
        labels?.push(names.get(parent)!);
        if(inactive.has(parent)){issue(n,"catalog");return null;}
      }
    }
    return parent;
  }
  const existingRules=autoClassify ? await tx`
    select source_label from peran.classification_rules where organization_id=${org}
      and source_profile in (${manualPrefix+source},${automaticPrefix+source})` : [];
  const covered=new Set(existingRules.map(r=>r.source_label));
  const proposed=new Map<string,{group:string;destination:string;lines:number}>();
  const inFile:string[]=[];
  let missing=0,preserved=0;
  function classify(v:typeof entries[number]["v"],n:number){
    const group=v.materialGroup;
    if(!group){missing++;return;}
    if(covered.has(group)){preserved++;return;}
    const rule=proposed.get(group);
    if(rule){rule.lines++;return;}
    const labels:string[]=[];
    const leaf=groupFor(v,n,labels);
    if(!leaf)return;
    proposed.set(group,{group,destination:labels.join(" → "),lines:1});
    create("classification_rules",{source_profile:automaticPrefix+source,source_label:group,subcategory_id:leaf});
  }
  function seed(kind:"items"|"suppliers",external:string,title:string|undefined,v:typeof entries[number]["v"],n:number){
    const code=scoped(kind)?[source,siteCode,external].map(encodeURIComponent).join(":"):external;
    const k=key(kind,code);
    const signature=key(title,kind==="items"?v.materialGroup:null);
    if(created.has(k) && created.get(k)!==signature){issue(n,"catalog");return;}
    const known=resolve(kind,external);
    if(known || !bootstrap)return known;
    if(!title || code.length>80 || title.length>200 || catalog.has(k)){issue(n,"catalog");return;}
    const parent=kind==="items"?groupFor(v,n):null;
    const id=create(kind,kind==="items"?{code,name:title,subcategory_id:parent}:{code,name:title});
    created.set(k,signature);
    catalog.set(k,{id,code,name:title,archived:false});
    if(scoped(kind)){
      create("erp_links",{site_id:siteId,source_key:source,kind,external_code:external,
        item_id:kind==="items"?id:null,supplier_id:kind==="suppliers"?id:null});
      alias.set(key(siteId,kind,external),id);
    }
    return id;
  }
  const originals=new Map([...vendors,...items].map(i=>[i.id,i]));
  for(const {n,key:ref,v} of entries){
    if(badRows.has(n)) continue;
    const label=JSON.parse(ref).join(" / ");
    if(p.kind==="items" || p.kind==="suppliers"){
      const kind=p.kind,external=(kind==="items"?v.item:v.vendor)!;
      const title=v.name||v.label;
      const existing=resolve(kind,external);
      const code=v.target || (scoped(kind)?[source,p.site,external].map(encodeURIComponent).join(":"):external);
      const found=catalog.get(key(kind,code));
      if(existing){
        const original=originals.get(existing);
        if(!original || original.archived || (v.target && original.code!==v.target) || (!v.target && title && original.name!==title))
          issue(n,"catalog");
        else {notes.push({n,label,kind:"same"});enrich({n,key:ref,v},existing);}
        continue;
      }
      if(v.target && (!scoped(kind)||!found||found.archived) || !v.target && (found||!title||code.length>80||title.length>160)){
        issue(n,"catalog");continue;
      }
      const id=found?.id??create(kind,{code,name:title!});
      if(scoped(kind)) create("erp_links",{site_id:siteId,source_key:source,kind,external_code:external,
        item_id:kind==="items"?id:null,supplier_id:kind==="suppliers"?id:null});
      notes.push({n,label,kind:found?"link":"new",after:code});
      enrich({n,key:ref,v},id);
      continue;
    }
    if(multi){siteCode=v.site!;siteId=ensureSite(siteCode);}
    let order=byOrder.get(v.order);
    const line=byLine.get(key(order?.id,Number(v.line)));
    if(line && line.site_id!==siteId){issue(n,"siteConflict");continue;}
    if(line?.is_deleted && (p.kind!=="orders" || !p.map.includes("deleted"))){issue(n,"deletedLine");continue;}
    if(p.kind==="book" || p.kind==="receipts"){
      if(!line || line.order_unit!==v.unit){issue(n,"unknownLine");continue;}
      if(p.kind==="receipts"){
        const move=receipts.get(ref);
        if(move){
          if(move.line_id!==line.id || day(move.posted_on)!==v.date || move.unit!==v.unit || micro(move.quantity)!==micro(v.qty!)) issue(n,"conflict");
          else notes.push({n,label,kind:"same"});
        }else{
          create("goods_receipts",{source_key:source,line_id:line.id,document_number:v.receipt!,document_line:+v.position!,
            document_year:+v.year!,quantity:v.qty!,unit:v.unit!,posted_on:v.date!});
          notes.push({n,label,kind:"new",after:v.qty+" "+v.unit});
        }
      } else {
        const old=open.get(line.id);
        const values={remaining:v.open!,due:v.due??(old?.due?day(old.due):null),observed_at:stamp.toISOString()};
        if(old && micro(old.remaining)===micro(v.open!) && (old.due?day(old.due):null)===values.due){notes.push({n,label,kind:"same"});continue;}
        if(old && +new Date(old.observed_at)>=+stamp){issue(n,"stale");continue;}
        if(old) changes.push({table:"open_positions",id:old.id,before:old.snapshot,values});
        else create("open_positions",{...values,line_id:line.id,source_key:source});
        notes.push({n,label,kind:old?"update":"new",before:old?.remaining,after:v.open});
      }
      continue;
    }
    if(line?.erp_fields?.returned && !p.map.includes("returned")){issue(n,"conflict");continue;}
    if(bootstrap && !autoClassify && !v.item)groupFor(v,n);
    const supplier=seed("suppliers",v.vendor!,v.name,v,n);
    if(!supplier||archived.has(supplier)){issue(n,"vendor",v.vendor);continue;}
    if(order && (order.supplier_id!==supplier || day(order.ordered_on)!==v.date || order.currency!==v.currency)){
      issue(n,"header");continue;
    }
    if(!order){
      const o={source_key:source,order_number:v.order!,supplier_id:supplier,ordered_on:v.date!,currency:v.currency!};
      order={...o,id:create("purchase_orders",o)};byOrder.set(v.order,order);
    }
    let itemId=v.item?seed("items",v.item,v.label,v,n):line?.item_id;
    if(itemId && archived.has(itemId) && !line){issue(n,"item");continue;}
    if(line && (line.source_item!==(v.item??null) || line.description!==(v.label??null) || line.order_unit!==v.unit ||
        (line.item_id && itemId!==line.item_id))){issue(n,"conflict");continue;}
    const skipMatch=(bootstrap || autoClassify) && !v.item && !input.choices?.[String(n)];
    if(!itemId && !skipMatch){
      const text=(v.label??"").trim().toUpperCase().replace(/\s+/g," ");
      const options=[...new Set([...rules.filter(r=>r.site_id===siteId&&r.supplier_id===supplier&&r.label===text).map(r=>r.code),
        ...text.split(/[^\p{L}\p{N}_./+-]+/u).map(x=>codes.get(x)).filter(Boolean)])];
      suggestions.push({n,label:v.item||text,options});
      const pick=input.choices?.[String(n)];
      if(pick===undefined) {issue(n,"choose");continue;}
      if(pick!==""){
        itemId=catalog.get(key("items",pick))?.id;
        if(!itemId){issue(n,"item");continue;}
      }
    }
    const extras:Record<string,string>={...line?.erp_fields};
    const stored=["infoRecord","siren","siret","vat","street","city","country","postcode","docType","docCategory","purchOrg","buyerGroup","company","storage","materialGroup","groupName","itemCategory","account","costCenter","rate","eur","due","open","openValue","invoiceQty","invoiceValue","complete","deleted","returned","agreement","incoterm","terms","creator"] as const;
    for(const k of stored)if(p.map.includes(k)){
      if(v[k])extras[k]=v[k]!;else delete extras[k];
    }
    if(line && !p.map.includes("eur") && micro(line.net_amount)!==micro(v.amount!))delete extras.eur;
    const deleted=!!v.deleted;
    const values={is_deleted:deleted,erp_fields:extras,quantity:v.qty!,net_amount:v.amount!,net_price:v.price??line?.net_price??null,
      price_unit:v.per?+v.per:line?.price_unit??null,price_uom:v.price?v.unit!:line?.price_uom??null,
      source_as_of:stamp.toISOString(),department_code:v.department??line?.department_code??null,item_id:itemId??null};
    const same=line && line.is_deleted===deleted &&
      key(Object.entries(line.erp_fields??{}).sort())===key(Object.entries(extras).sort()) && micro(line.quantity)===micro(v.qty!) && micro(line.net_amount)===micro(v.amount!) &&
      line.item_id===values.item_id && line.department_code===values.department_code &&
      (!v.price || (line.net_price!==null && line.net_price.replace(/(\.\d*?)0+$/,"$1").replace(/\.$/,"")===v.price && line.price_unit===values.price_unit && line.price_uom===values.price_uom));
    if(!same && line && +new Date(line.source_as_of)>=+stamp){issue(n,"stale");continue;}
    // An unchanged order may still need a rule on a later import.
    if(autoClassify){
      if(line)inFile.push(line.id);
      if(!deleted && !v.item && !itemId)classify(v,n);
    }
    if(same){notes.push({n,label,kind:"same"});continue;}
    if(line) changes.push({table:"purchase_order_lines",id:line.id,before:line.snapshot,values});
    else create("purchase_order_lines",{...values,source_key:source,order_id:order.id,line_no:+v.line!,site_id:siteId,
      source_item:v.item??null,description:v.label??null,order_unit:v.unit!});
    spend.set(v.currency!,(spend.get(v.currency!)??BigInt(0))+(deleted?BigInt(0):micro(v.amount!))-(line?.is_deleted?BigInt(0):micro(line?.net_amount??"0")));
    notes.push({n,label,kind:line?"update":"new",before:line?.is_deleted?"0":line?.net_amount,after:(deleted?"0":v.amount)+" "+v.currency});
  }
  const totals=Object.fromEntries([...spend].map(([k,v])=>[k,money(v)]));
  const made=(table:Table)=>changes.filter(c=>c.table===table && !c.before).length;
  const groups=[...proposed.values()];
  // Rules span all sites and years. Show their impact outside this file before confirmation.
  const [outside]=groups.length?await tx`select count(*)::int as lines from peran.purchase_order_lines
    where organization_id=${org} and source_key=${source} and not is_deleted
      and item_id is null and source_item is null and erp_fields->>'materialGroup'=any(${[...proposed.keys()]}::text[])
      and not (id=any(${inFile}::uuid[]))`:[];
  const classification=autoClassify?{groups,lines:groups.reduce((sum,g)=>sum+g.lines,0),
    outside:Number(outside?.lines??0),preserved,missing}:undefined;
  const summary={repeatedGroups:[...repeatedGroups],classification,totals,newSite:site||multi?null:p.site,
    addedItems:made("items"),addedSuppliers:made("suppliers"),addedGroups:made("categories"),addedSites:made("sites"),
    sourceEuro:p.kind==="orders"&&entries.length&&entries.every(e=>e.v.eur!==undefined)?
      money(entries.reduce((n,e)=>n+(e.v.deleted?BigInt(0):micro(e.v.eur!)),BigInt(0))):null,
    deleted:entries.filter(e=>e.v.deleted).length,returns:entries.filter(e=>e.v.returned).length,
    uncoded:p.kind==="orders"?entries.filter(e=>!e.v.item).length:0,duplicates:duplicates.length,created:notes.filter(r=>r.kind==="new").length,
    updated:notes.filter(r=>r.kind==="update").length,linked:notes.filter(r=>r.kind==="link").length,
    same:notes.filter(r=>r.kind==="same").length};
  const fileHash=hash([p.site,p.kind,entries.map(e=>JSON.stringify(Object.entries(e.v).sort())).sort()]);
  // A rules-only run has its own journal entry. Never bypass file replay protection for order edits.
  const rulesOnly=groups.length>0 && changes.every(c=>
    ["families","categories","subcategories","classification_rules"].includes(c.table));
  const [parentRun]=rulesOnly?await tx`select id from peran.import_runs where organization_id=${org}
    and source_key=${source} and status='applied' order by created_at desc limit 1`:[];
  const fingerprint=rulesOnly?hash(["classification",fileHash,parentRun?.id,[...proposed.keys()].sort()]):fileHash;
  const altersData=changes.some(c=>c.table!=="sites");
  if(altersData && !issues.length){
    const [prior]=await tx`select id from peran.import_runs where organization_id=${org} and source_key=${source}
      and file_sha256=${fingerprint} and status='applied'`;
    if(prior) issue(entries[0].n,"stale");
  }
  // Stabilise only IDs allocated in this simulation. Existing foreign keys must match at confirmation.
  const generated=new Map(changes.filter(c=>!c.before).map((c,i)=>[c.id,i]));
  const plan=changes.map(c=>[c.table,c.before,Object.entries(c.values).map(([field,x])=>
    [field,field.endsWith("_id")&&typeof x==="string"&&generated.has(x)?{created:generated.get(x)}:x])]);
  const signature=hash([model.id,input.rows,input.choices,input.stamp,notes,totals,classification,plan]);
  const ready=!issues.length && altersData;
  if(!input.confirm) return {preview:{summary,duplicates,issues,notes:notes.slice(0,5000),truncated:notes.length>5000,suggestions,signature,ready}};
  if(!ready||signature!==input.confirm) invalid("stale");
  const [run]=await tx`insert into peran.import_runs(organization_id,source_key,profile_id,file_sha256,
    source_as_of,created_by,row_count,status,applied_at,applied_by)
    values(${org},${source},${model.id},${fingerprint},${stamp.toISOString()},${user},${input.rows.length},'applied',now(),${user}) returning id`;
  const events=await execute(tx,org,changes);
  await tx`insert into peran.import_journal(organization_id,run_id,summary,changes)
    values (${org},${run.id},${JSON.stringify(summary)}::text::jsonb,${JSON.stringify(events)}::text::jsonb)`;
  return {applied:run.id};
}
export type Simulation=NonNullable<Awaited<ReturnType<typeof runBatch>>["preview"]>;
