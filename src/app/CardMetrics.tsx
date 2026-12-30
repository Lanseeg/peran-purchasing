import {Loading} from "./Loading";
import {useContext,useEffect,useState,useRef} from "react";
import {useTranslation} from "react-i18next";
import {Qualifications} from "./Qualifications";
import {motion,useReducedMotion} from "framer-motion";
import {Display} from "./Personal";
import {Award,ArrowUpRight,RefreshCw} from "lucide-react";
import {DeskTools} from "./DeskTools";
import {siteImpacts} from "./site-series";
import {Chart} from "./Chart";
import {More} from "./Progressive";
import {histories,status,reference} from "./qualification-status";
import type {Library} from "./TechnicalLibrary";
import type {itemInfoRecords,supplierMetrics,priceHistory,itemSpecs} from "../db/card-metrics";
import "./cards.scss";

function useCard<T>(section:string,code?:string,item?:string,plant?:string){
  const {organization,expectedUser,update,period,plant:windowPlant}=useContext(DeskTools);
  const {t}=useTranslation();
  const [data,set]=useState<T>();
  const [error,fail]=useState("");
  const [pending,wait]=useState(true);
  const [retry,reload]=useState(0);
  const body=JSON.stringify({organization,expectedUser,section,code,item,plant:section==="metrics"||section==="infoRecords"?windowPlant:plant,year:section==="metrics"?period:undefined,action:section==="technical"?"technical":"cardMetrics"});
  async function load(signal:AbortSignal,change?:object){
    wait(true);fail("");
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),body:change?JSON.stringify({...JSON.parse(body),change}):body});
      const result=await response.json();
      if(!response.ok)throw Error(result.issue);
      if(!signal.aborted){set(result);if(change&&["specs","technical"].includes(section))window.dispatchEvent(new Event("peran:reference"));return true;}
    }catch(e){if(!signal.aborted)fail(e instanceof Error&&["techConflict","techMigration","techInvalid"].includes(e.message)?e.message:"techFailure");}
    finally{if(!signal.aborted)wait(false);}
    return false;
  }
  useEffect(()=>{
    const c=new AbortController();
    void load(c.signal);
    return ()=>c.abort();
    // The serialized request contains all identifiers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[body,update,retry]);
  const refresh=<button type="button" disabled={pending} title={t("refreshData")} aria-label={t("refreshData")} onClick={()=>reload(v=>v+1)}><RefreshCw size={15}/></button>;
  const notice=error?<div role="alert">{t(error)} {refresh}</div>:pending?<div className="short-wave"><Loading compact={data!==undefined} shape={section==="technical"||section==="specs"?"rows":undefined}/></div>:null;
  return {data,notice,refresh,pending,save:(change:object)=>load(new AbortController().signal,change)};
}

export function ItemInfoRecords({item}:{item:string}){
  const {t}=useTranslation();
  const {data,notice,pending}=useCard<Awaited<ReturnType<typeof itemInfoRecords>>>("infoRecords",undefined,item);
  if(pending)return null;
  if(!data?.length)return notice;
  return <details className="card18">
    <summary>{t("field_infoRecord")} · {data.length}</summary>
    {data.map((r,i)=><div key={i}><strong>{r.reference}</strong> · {r.vendor} · {r.name}
      <small> · {r.source} / {r.site}</small></div>)}
  </details>;
}

export function ItemSpecs({item,writable}:{item:string;writable:boolean}){
  const {t}=useTranslation();
  const {data=[],refresh,save,pending,notice}=useCard<Awaited<ReturnType<typeof itemSpecs>>>("specs",undefined,item);
  const choices=data.filter(d=>!d.archived&&!d.linked);
  return <section className="card18"><h3>{t("spec18")} {refresh}</h3>{notice}
    {data.filter(d=>d.linked).map(d=><details key={d.id}>
      <summary>{d.issuer} · {d.code} · {d.edition} · {d.title} {d.archived&&t("q_review")}</summary>
      <p>{d.scope}</p>
      {d.link.startsWith("https://")&&<a href={d.link} target="_blank" rel="noopener noreferrer">{t("techOpen")}</a>}
      {writable&&<button type="button" disabled={pending} onClick={()=>{if(confirm(t("detach18")))void save({operation:"unlink",document:d.id});}}>{t("unlink18")}</button>}
    </details>)}
    {!pending&&!data.some(d=>d.linked)&&<small>{t("noSpec18")}</small>}
    {writable&&!!choices.length&&<form onSubmit={e=>{e.preventDefault();void save({operation:"link",document:new FormData(e.currentTarget).get("document")});}}>
      <select aria-label={t("qDoc")} required name="document" defaultValue=""><option disabled value="">— {t("qDoc")}</option>
        {choices.map(d=><option key={d.id} value={d.id}>{d.issuer} · {d.code} · {d.edition} · {d.title}</option>)}</select>
      <button disabled={pending}>{t("link18")}</button>
    </form>}
  </section>;
}

export function SupplierQualifications({code,writable,product=false}:{product?:boolean;code:string;writable:boolean}){
  const {t}=useTranslation();
  const [adding,add]=useState(false);
  const {data,refresh,notice,save,pending}=useCard<Library>("technical");
  const {jump}=useContext(DeskTools);
  const vendor=(product?data?.products:data?.suppliers)?.find(v=>v.code===code);
  const list=histories(data?.records.filter(d=>(product?d.item:d.supplier)===vendor?.id)??[]);
  return <section className="card18"><h3>{t(product?"productQual18":"techQualifications")} {data&&<> &middot; {list.length}</>} {refresh}
    {vendor&&writable&&!adding&&<button disabled={pending} onClick={()=>add(true)}><Award size={18}/>{t("qNew")}</button>}</h3>{notice}
    {adding&&vendor&&data&&<div className="tech">{data.documents.some(d=>!d.archived)?
      <Qualifications product={product} fixed={product?undefined:vendor.id} fixedItem={product?vendor.id:undefined} initial="" data={data} writable={writable} disabled={pending} save={save} edit={add}/>:
      <><p>{t(product?"qProductNeed":"qNeed")}</p><button onClick={()=>add(false)}>{t("cancel")}</button></>}</div>}
    {data&&list.map(([d,...past])=>{
      const doc=data.documents.find(row=>row.id===d.document)!;
      const other=product?data.suppliers.find(s=>s.id===d.supplier):data.products.find(i=>i.id===d.item);
      return <details key={d.id}><summary>{product&&doc.kind==="customer"&&doc.issuer+" / "}{other&&other.code+" "+other.name+" / "}{t("q_"+d.kind)} · {d.scope} · <b>{t("q_"+status(d,data.today,doc.archived||!!vendor?.archived||!!other?.archived))}</b></summary>
        {other&&<button onClick={()=>jump({kind:product?"supplier":"item",code:other.code},other.archived)}>{other.name}<ArrowUpRight size={16}/></button>}
        <strong>{reference(doc)} · {doc.title}</strong>
        {doc.link.startsWith("https://")&&<a href={doc.link} target="_blank" rel="noopener noreferrer">{t("techOpen")}</a>}
        {[d,...past].map(row=><p key={row.id}>#{row.revision} · {t("qual_"+row.decision)} · {row.starts||"—"} → {row.expires||"—"} · {row.evidence} {row.notes}</p>)}
      </details>;
    })}
  </section>;
}

export function SupplierMetrics({code}:{code?:string}){
  const {t,i18n}=useTranslation();
  const {jump}=useContext(DeskTools);
  const {data,notice}=useCard<Awaited<ReturnType<typeof supplierMetrics>>>("metrics",code);
  const [mode,view]=useState(code?"orders18":"rank18");
  const [selected,choose]=useState<string>();
  const reduce=useReducedMotion();
  const animate=useContext(Display).animations&&!reduce;
  if(!data||notice)return notice;
  const {ranking,months,delivery:d,master,erp}=data;
  const ranked=mode==="rank18";
  const count=mode==="orders18";
  const rows=ranked?ranking.map((r,index)=>({index,label:r.name,value:r.value??0})):
    months.map((r,index)=>({index,label:r.month,value:count?r.orders:r.value??0}));
  const point=rows.find(r=>r.label===selected);
  const missing=!count&&(ranked?ranking:months).some(r=>r.value===null);
  const fmt=(n:number)=>n.toLocaleString(i18n.language,{maximumFractionDigits:2})+(count?"":" €");
  const late=d.open?Math.round(d.late*100/d.open):null;
  return <motion.section className="card18" initial={animate?{opacity:0,y:12}:false} animate={{opacity:1,y:0}} transition={{duration:.32,ease:"easeOut"}}>{notice}
    {!months.length&&<small>{t("noLinkedOrders")}</small>}
    {!!months.length&&<div className="modes18">{(code?["orders18","amount18","legal18"]:["rank18","orders18","amount18"]).map(k=>
        <button key={k} aria-pressed={mode===k} onClick={()=>{view(k);choose(undefined);}}>{t(k)}</button>)}</div>}
    {!!months.length&&mode!=="legal18"&&<>
      {missing?<small>{t("gap18")}</small>:<><Chart mode={ranked?"bars":"trend"} rows={rows} title={t(mode)}
        format={fmt} integer={count} visit={i=>ranked?jump({kind:"supplier",code:ranking[i].code},ranking[i].archived):choose(rows[i]?.label)}/>
        {point&&<strong>{point.label} · {fmt(point.value)}</strong>}</>}
      <div className="delivery18"><div><b>OTD · {d.complete?Math.round(100*d.ontime/d.complete)+" %":"—"}</b> {d.ontime} / {d.complete}</div>
        <div><b>{t("late18")} · {late===null?"—":late+" %"}</b> {d.late} / {d.open}
        {late!==null&&<meter min={0} max={100} value={late} optimum={0} low={5} high={15}/>}</div>
      </div>
      <small>{t("delivery18")}</small>
    </>}
    {code&&(mode==="legal18"||!months.length)&&<section><h3>{t("erpSite18")}</h3><small>{t("siteLedger18")}</small>
      {[...master,...erp].map((r,i)=><div className="identity18" key={i}>
        <strong>{i<master.length?t("doc_suppliers"):t("orders")} · {r.source_key} / {r.site} · {r.observed}</strong>
        {["siren","siret","vat","external_code","street","postcode","city","country","email","phone","industry","terms","incoterm"].map(k=>
          <div key={k}><small>{t("field_"+k)}</small><span>{r[k]||"—"}</span></div>)}
      </div>)}
      <small>{t("masterGuide")}</small>
    </section>}
  </motion.section>;
}

export function PriceMonitor({period,plant,bySite}:{period?:number;plant?:string;bySite:boolean}){
  const {t,i18n}=useTranslation();
  const {jump,plants=[]}=useContext(DeskTools);
  const [selectedSite,pickSite]=useState("");
  const {data:all,notice}=useCard<Awaited<ReturnType<typeof priceHistory>>>("ppv",undefined,undefined,plant);
  const data=period?all?.filter(r=>r.month.startsWith(period+"-")):all;
  const [iso,currency]=useState("");
  const anchor=useRef<HTMLElement>(null);
  const [query,search]=useState("");
  const [series,inspect]=useState("");
  const [month,choose]=useState("");
  const [limit,more]=useState(25);
  useEffect(()=>{pickSite("");choose("");inspect("");more(25);},[bySite]);
  if(!data)return notice;
  const codes=[...new Set(data.map(r=>r.currency))].sort();
  const unit=codes.includes(iso)?iso:codes.includes("EUR")?"EUR":codes[0];
  const rows=data.filter(r=>r.currency===unit&&[r.code,r.vendor,r.name,r.site].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const sums=new Map<string,number>();
  for(const r of rows)if(r.impact!==null)sums.set(r.month,(sums.get(r.month)??0)+r.impact);
  const points=[...sums].map(([label,value],index)=>({index,label,value,color:value>0?"#ee8153":"#3cbcb2"}));
  const fmt=(v:number,precision=2)=>v.toLocaleString(i18n.language,{maximumFractionDigits:precision})+" "+unit;
  const key=(r:typeof rows[number])=>JSON.stringify([r.code,r.vendor,r.site,r.unit,r.currency]);
  const history=rows.filter(r=>key(r)===series);
  const sites=bySite?siteImpacts(rows,points.map(p=>p.label),plants):undefined;
  const selected=sites?.find(c=>c.id===selectedSite);
  const list=(history.length?history:rows).filter(r=>(!month||month===r.month)&&(!selected||selected.id===r.site)).reverse();
  const reset=()=>{pickSite("");choose("");more(25);};
  return <section className="card18" ref={anchor}><h3>{t("ppv18")}</h3>{notice}
    <div className="modes18"><input type="search" placeholder={t("filter18")} aria-label={t("filter18")} value={query} onChange={e=>{search(e.target.value);reset();inspect("");}}/>
      <select aria-label={t("field_currency")} value={unit??""} onChange={e=>{currency(e.target.value);reset();inspect("");}}>
        {codes.map(c=><option key={c}>{c}</option>)}</select></div>
    <small>{t(bySite?"ppvSiteGuide":"ppvGuide18")}</small>
    {history.length?<><button onClick={()=>{inspect("");choose("");}}>{t("techBack")} · PPV</button>
      <strong>{history[0].code} · {history[0].name} · {history[0].vendor} · {history[0].site}</strong>
      <Chart mode="trend" rows={history.map((r,index)=>({index,value:r.price,label:r.month}))}
        title={t("priceTrend18")} format={v=>fmt(v,6)+" / "+history[0].unit} visit={i=>choose(history[i].month)}/>
      <small>{t("priceTrend18")} · {unit} / {history[0].unit}</small></>:points.length?<><Chart mode="bars" title={t("ppv18")} format={fmt} rows={points} categories={sites} visit={(i,c)=>{choose(points[i].label);pickSite(c?.id??"");more(25);}}/>
      <b>PPV · {selected&&selected.label+" · "}{month||t("all")} · {fmt(selected?selected.values[points.findIndex(p=>p.label===month)]:month?sums.get(month)??0:points.reduce((s,p)=>s+p.value,0))}</b></>:<p>{t("noPpv18")}</p>}
    {month&&<button onClick={reset}>{t("qReset")}</button>}
    {list.slice(0,limit).map((r,i)=><div className="priceRow18" key={i}><button className="ppv18" title={t("priceTrend18")} onClick={()=>{inspect(key(r));reset();anchor.current?.closest(".content")?.scrollTo(0,0);}}>

      <span>{r.month} · {r.code} · {r.name}<small>{r.vendor} · {r.site} · {r.qty} {r.unit} · {r.baseline===null?"—":fmt(r.baseline,6)} → {fmt(r.price,6)} / {r.unit}</small></span>
      <b>{r.impact===null?"—":fmt(r.impact)}</b></button><button title={r.code} aria-label={r.code} onClick={()=>jump({kind:"item",code:r.code},r.archived)}><ArrowUpRight size={16}/></button></div>)}
    <More shown={limit} total={list.length} load={()=>more(n=>n+25)}/>
  </section>;
}
