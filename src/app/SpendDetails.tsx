import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import type {Report,Slice} from "../db/purchasing";
import type {Segment} from "../db/segments";
import type {spendSettings} from "../db/spend-settings";
import {ItemMatch} from "./ItemMatch";

type Access={organization:string;expectedUser:string;refresh:()=>void};
type Settings=Awaited<ReturnType<typeof spendSettings>>;
function useSettings({organization,expectedUser}:Access,section:"rules"|"rates"){
  const [data,set]=useState<Settings>();
  const [failed,fail]=useState(false);
  const [busy,lock]=useState(true);
  async function load(change?:object,signal?:AbortSignal){
    lock(true);fail(false);
    try{
      const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:signal??AbortSignal.timeout(30000),body:JSON.stringify({organization,expectedUser,action:"spendSettings",section,change})});
      if(!res.ok)throw Error();
      const next=await res.json();
      if(!signal?.aborted)set(next);
      return true;
    } catch {if(!signal?.aborted)fail(true);return false;}
    finally{if(!signal?.aborted)lock(false);}
  }
  useEffect(()=>{const c=new AbortController();void load(undefined,c.signal);return ()=>c.abort();},[organization,expectedUser,section]);
  return {data,load,busy,failed};
}

export function Budget(props:Access){
  const {t}=useTranslation();
  const {data,load,busy,failed}=useSettings(props,"rates");
  const [year,pick]=useState(new Date().getFullYear());
  const [currency,select]=useState("USD");
  const [input,edit]=useState("");
  const [saved,notify]=useState("");
  const rate=input.trim().replace(",",".");
  const row=data?.rates?.find(r=>r.year===year&&r.currency===currency);
  const reset=()=>{edit("");notify("");};
  return <details className="pp-budget"><summary>{t("fxAnnual")}</summary>
    <p>{t("fxHint")}</p>
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    {data?.editable&&<form onSubmit={async e=>{
      e.preventDefault();
      if(!window.confirm(t("fxConfirm")+" · "+year+" · 1 EUR = "+rate+" "+currency+" ?"))return;
      if(await load({kind:"rate",year,currency,rate,previous:row?.id??null})){
        edit("");notify(t("fxSaved"));props.refresh();
      }
    }}>
      <label>{t("year")}<input type="number" min="1900" max="2200" required value={year||""} onChange={e=>{pick(+e.target.value);reset();}}/></label>
      <label>{t("field_currency")}<select value={currency} onChange={e=>{select(e.target.value);reset();}}>
        {[...new Set(["USD","GBP","JPY","CNY","CHF",...data.currencies])].map(c=><option key={c}>{c}</option>)}
      </select></label>
      <label>1 EUR = … {currency}<input inputMode="decimal" required placeholder={row?.rate??"—"} value={input} onChange={e=>{edit(e.target.value);notify("");}}/></label>
      <button className="primary" disabled={busy||!/^\d{1,16}([.]\d{1,12})?$/.test(rate)||+rate<=0}>{t("saveEntry")}</button>
    </form>}
    {saved&&<p role="status">{saved}</p>}
    {busy&&<p>{t("busy")}</p>}
    {data&&!data.editable&&<p>{t("fxRestricted")}</p>}
    {data?.rates?.map(r=><p key={r.id}>{r.year} · 1 EUR = {r.rate} {r.currency}</p>)}
  </details>;
}

export function SpendDetails(props:Access & {slice:Slice;iso:string;currency:string;nodes:Segment[];unclassified:boolean;jump:(code:string)=>void}){
  const {organization,expectedUser,refresh,slice,iso,nodes}=props;
  const {t,i18n}=useTranslation();
  const {data,load,busy,failed}=useSettings(props,"rules");
  const [search,find]=useState("");
  const [field,by]=useState("materialGroup");
  const [group,pick]=useState<Report["groups"][number]>();
  const [leaf,select]=useState("");
  const [page,show]=useState(0);
  const [report,set]=useState<Report>();
  const [error,fail]=useState(false);
  const [retry,reload]=useState(0);
  const {basis}=slice;
  const query=JSON.stringify({action:"purchasing",organization,expectedUser,currency:props.currency,
    slice:{...slice,basis,drill:{iso,field,page,value:group?.value,source:group?.source}}});
  useEffect(()=>{
    const c=new AbortController();fail(false);set(undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:query,
      signal:AbortSignal.any([c.signal,AbortSignal.timeout(45000)])})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(d=>{if(!c.signal.aborted)set(d.book);}).catch(()=>{if(!c.signal.aborted)fail(true);});
    return ()=>c.abort();
  },[query,retry]);
  const all=report?.groups??[];
  const count=group?.lines??all.reduce((s,r)=>s+r.lines,0);
  const index=new Map(nodes.map(n=>[n.id,n]));
  const labels=nodes.filter(n=>n.level==="sub").map(n=>{
    const c=index.get(n.parent!),f=index.get(c?.parent??"");
    return {id:n.id,name:[f?.name,c?.name,n.name].join(" › "),inactive:n.archived||c?.archived||f?.archived};
  });
  const amount=(text:string)=>Number(text).toLocaleString(i18n.language,{maximumFractionDigits:2})+" "+iso;
  function filter(g?:typeof group){pick(g);show(0);select("");}
  return <section className="pp-lines">
    {props.unclassified&&<p>{t("spNone")}</p>}
    <label>{t("spGroup")}<select value={field} onChange={e=>{by(e.target.value);find("");filter();}}>
      {["materialGroup","vendor","item","description","costCenter","buyerGroup","company","purchOrg","docType","account","storage"].map(k=>
        <option key={k} value={k}>{t("field_"+(k==="description"?"label":k))}</option>)}
    </select></label>
    {error?<button onClick={()=>reload(v=>v+1)}>{t("spError")}</button>:!report?<small role="status">{t("poLoading")}</small>:<>
      {all.length>10&&<input type="search" aria-label={t("search")} placeholder={t("search")} value={search} onChange={e=>find(e.target.value)}/>}
      <div className="pp-groups">{all.filter(g=>[g.value,g.source,g.label].join(" ").toLowerCase().includes(search.trim().toLowerCase())).map((g,i)=>
        <button key={i} aria-pressed={group?.value===g.value&&group.source===g.source} onClick={()=>filter(g)}>
          <span>{[g.source,g.value,g.label].filter(Boolean).join(" · ")||"—"} <small>({g.lines})</small></span><b>{amount(g.amount)}</b>
        </button>)}</div>
      {group&&<button onClick={()=>filter()}>← {t("all")} · {group.value||"—"}</button>}
      {props.unclassified && field==="materialGroup"&&group?.value&&data?.writable&&<>
        <label>{t("spAssign")} · {group.source} / {group.value}
          <select value={leaf} onChange={e=>select(e.target.value)}>
            <option value="">—</option>
            {labels.filter(n=>!n.inactive).map(n=><option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </label>
        <small>{t("spRule")}</small>
        <button className="primary" disabled={busy||!leaf} onClick={async()=>{
          if(window.confirm(t("spRule")+"\n"+group.source+" · "+group.value+" → "+labels.find(l=>l.id===leaf)?.name+" ?")&&
            await load({kind:"add",source:group.source,group:group.value,leaf}))refresh();
        }}>{t("spApply")}</button>
      </>}
      <strong>{t("spRows")} · {count}</strong>
      {report.details.map(r=><details key={r.line_id}>
        <summary>{r.order_number} / {r.line_no} · {r.vendor} · <b>{amount(r.amount)}</b></summary>
        <p>{r.description}</p>
        {r.material?<button onClick={()=>props.jump(r.material!)}>{t("item")} · {r.material} ↗</button>:
          r.source_item?<span>{r.source_item}</span>:<ItemMatch line={r.line_id} demo={false} organization={organization} expectedUser={expectedUser} refresh={async()=>refresh()}/>}
      </details>)}
      {count>25&&<div className="source-tabs"><button disabled={!page} onClick={()=>show(page-1)}>←</button>
        {page+1} / {Math.ceil(count/25)}<button disabled={(page+1)*25>=count} onClick={()=>show(page+1)}>→</button></div>}
    </>}
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    {!!data?.rules?.length&&<details><summary>{t("spRules")} · {data.rules.length}</summary>
      {data.rules.map(r=><p key={r.id}>{r.source} · {r.group} → {labels.find(n=>n.id===r.leaf)?.name}
        {data.writable&&<button disabled={busy} onClick={async()=>{
          if(window.confirm(t("spRemove")+" · "+r.group+" ?")&&await load({kind:"remove",id:r.id}))refresh();
        }}>{t("spRemove")}</button>}</p>)}
    </details>}
  </section>;
}
