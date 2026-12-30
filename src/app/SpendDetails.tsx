import {missingRates} from "./missing-rates";
import {SpendFlow,type PlotMode} from "./ItemHistory";
import {Loading} from "./Loading";
import {More} from "./Progressive";
import {destinations,matchingDestination} from "./spend-classification";
import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import type {Report,Slice} from "../db/purchasing";
import type {Segment} from "../db/segments";
import type {spendSettings} from "../db/spend-settings";
import {ItemMatch} from "./ItemMatch";

type Access={organization:string;expectedUser:string;refresh:()=>void};
type Settings=Awaited<ReturnType<typeof spendSettings>>;
function useSettings({organization,expectedUser}:Access,section:"rules"|"rates",enabled=true){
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
  useEffect(()=>{if(!enabled)return;const c=new AbortController();void load(undefined,c.signal);return ()=>c.abort();},[organization,expectedUser,section,enabled]);
  return {data,load,busy,failed};
}

export function Budget(props:Access & {target:string}){
  const panel=useRef<HTMLDetailsElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const {t}=useTranslation();
  const {data,load,busy,failed}=useSettings(props,"rates");
  const [year,pick]=useState(new Date().getFullYear());
  const [currency,select]=useState("USD");
  const [input,edit]=useState("");
  const [saved,notify]=useState("");
  const rate=input.trim().replace(",",".");
  const row=data?.rates?.find(r=>r.year===year&&r.currency===currency);
  const reset=()=>{edit("");notify("");};
  const gaps=missingRates(data?.usage??[],data?.rates??[],props.target);
  function list(title:string,rows:typeof gaps.eur){
    return rows.length>0&&<div className="fx-gaps" role="status">
      <strong>{title}</strong>
      {rows.map(g=>data?.editable?<button type="button" key={g.year+g.currency} disabled={busy}
        onClick={()=>{
          pick(g.year);select(g.currency);reset();
          if(panel.current)panel.current.open=true;
          requestAnimationFrame(()=>field.current?.focus());
        }}>{g.currency} · {g.year}</button>:<span key={g.year+g.currency}>{g.currency} · {g.year}</span>)}
    </div>;
  }
  return <>
    {list(t("fxNeeds"),gaps.eur)}
    {list(t("fxBudgetNeeds")+" · "+props.target,gaps.budget)}
    {busy&&<Loading compact/>}
    {saved&&<p role="status">{saved}</p>}
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    <details ref={panel} className="pp-budget"><summary>{t("fxAnnual")}</summary>
    <p>{t("fxHint")}</p>
    {data?.editable&&<form onSubmit={async e=>{
      e.preventDefault();
      if(!window.confirm(t("fxConfirm")+" · "+year+" · 1 EUR = "+rate+" "+currency+" ?"))return;
      if(await load({kind:"rate",year,currency,rate,previous:row?.id??null})){
        edit("");notify(t("fxSaved"));props.refresh();
      }
    }}>
      <label>{t("year")}<input name="rate-year" type="number" min="1900" max="2200" required value={year||""} onChange={e=>{pick(+e.target.value);reset();}}/></label>
      <label>{t("field_currency")}<select name="rate-currency" value={currency} onChange={e=>{select(e.target.value);reset();}}>
        {[...new Set(["USD","GBP","JPY","CNY","CHF",...data.currencies])].map(c=><option key={c}>{c}</option>)}
      </select></label>
      <label>1 EUR = … {currency}<input ref={field} name="rate-value" inputMode="decimal" required placeholder={row?.rate??"—"} value={input} onChange={e=>{edit(e.target.value);notify("");}}/></label>
      <button className="primary" disabled={busy||!/^\d{1,16}([.]\d{1,12})?$/.test(rate)||+rate<=0}>{t("saveEntry")}</button>
    </form>}
    {data&&!data.editable&&<p>{t("fxRestricted")}</p>}
    {data?.rates?.map(r=><p key={r.id}>{r.year} · 1 EUR = {r.rate} {r.currency}</p>)}
  </details></>;
}

export function ClassificationRules(props:Access & {nodes:Segment[]}){
  const {t}=useTranslation();
  const {refresh,nodes}=props;
  const labels=destinations(nodes);
  const {data,load,busy,failed}=useSettings(props,"rules");
  return <section className="pp-lines">
    {busy&&!data&&<Loading compact/>}
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    {data?.rules&&<details open className="pp-rules"><summary>{t("spRules")} · {data.rules.length}</summary>
      {!data.rules.length&&<p>{t("spNoRules")}</p>}
      <div>{data.rules.map(r=><p key={r.id}>{r.automatic && <strong>{t("sapAutomatic")} · </strong>}{r.source} · {r.group} → {labels.find(n=>n.id===r.leaf)?.name}
        {data.writable&&<button disabled={busy} onClick={async()=>{
          if(window.confirm(t("spRemove")+" · "+r.group+" ?")&&await load({kind:"remove",id:r.id}))refresh();
        }}>{t("spRemove")}</button>}</p>)}</div>
    </details>}
  </section>;
}

export function SpendDetails(props:Access & {slice:Slice;iso:string;currency:string;nodes:Segment[];unclassified:boolean;vendor:(code:string,archived:boolean)=>void;jump:(code:string)=>void}){
  const {organization,expectedUser,refresh,slice,iso,nodes}=props;
  const {t,i18n}=useTranslation();
  const {data,load,busy,failed}=useSettings(props,"rules",props.unclassified);
  const [search,find]=useState("");
  const lines=useRef<HTMLElement>(null);
  const [mode,chooseMode]=useState<PlotMode>();
  const [limit,extend]=useState(40);
  const [field,by]=useState(props.unclassified?"materialGroup":"description");
  const [group,pick]=useState<Report["groups"][number]>();
  const [leaf,select]=useState("");
  const [page,show]=useState(0);
  const [loading,wait]=useState(false);
  const [report,set]=useState<Omit<Report,"details">&{details:Report["details"][number][]}>();
  const [error,fail]=useState(false);
  const [retry,reload]=useState(0);
  const {basis}=slice;
  const query=JSON.stringify({action:"purchasing",organization,expectedUser,currency:props.currency,
    slice:{...slice,basis,summaryOnly:true,drill:{iso,field,page,value:group?.value,source:group?.source}}});
  useEffect(()=>{
    const c=new AbortController();fail(false);wait(true);if(!page)set(old=>old?{...old,details:[]}:undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:query,
      signal:AbortSignal.any([c.signal,AbortSignal.timeout(45000)])})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(({book}:{book:Report})=>{
        if(c.signal.aborted)return;
        set(old=>{
          if(!page||!old)return book;
          const seen=new Set(old.details.map(r=>r.line_id));
          return {...book,details:[...old.details,...book.details.filter(r=>!seen.has(r.line_id))]};
        });
      }).catch(()=>{if(!c.signal.aborted)fail(true);})
      .finally(()=>{if(!c.signal.aborted)wait(false);});
    return ()=>c.abort();
  },[query,retry]);
  const all=report?.groups??[];
  const queryText=search.trim().toLowerCase();
  const matches=queryText?all.filter(g=>[g.value,g.source,g.label].join(" ").toLowerCase().includes(queryText)):all;
  const peak=all.reduce((max,g)=>Math.max(max,Math.abs(Number(g.amount))),0);
  const count=group?.lines??all.reduce((s,r)=>s+r.lines,0);
  const withoutItem=group?.withoutItem??all.reduce((sum,r)=>sum+r.withoutItem,0);
  const labels=destinations(nodes);
  const active=labels.filter(n=>n.active);
  const binding=data?.bindings?.find(b=>b.source===group?.source&&b.code===group?.value);
  const suggested=group&&field==="materialGroup"?(binding?active.find(n=>n.id===binding.leaf):
    matchingDestination(active,group.source,group.value)):undefined;
  const target=active.find(n=>n.id===leaf);
  const amount=(text:string)=>Number(text).toLocaleString(i18n.language,{maximumFractionDigits:2})+" "+iso;
  const textMode=field==="description";
  const selectedText=textMode&&!!group;
  function filter(g?:typeof group){
    if(textMode && g!==group){
      set(undefined);
      const panel=lines.current,container=panel?.closest(".content");
      if(panel&&container)container.scrollTop+=panel.getBoundingClientRect().top-container.getBoundingClientRect().top-10;
    }
    pick(g);show(0);select("");fail(false);}
  return <section ref={lines} className="pp-lines">
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    {props.unclassified&&<>
      <p>{t("spNone")}</p>
      {data&&(!data.writable||!group||field!=="materialGroup")&&<small>{t(data.writable?"spGuide":"spViewer")}</small>}
    </>}
    <label>{t("spGroup")}<select name="group-field" value={field} onChange={e=>{set(undefined);by(e.target.value);find("");extend(40);filter();}}>
      {["materialGroup","vendor","item","description","costCenter","buyerGroup","company","purchOrg","docType","account","storage"].map(k=>
        <option key={k} value={k}>{t(k==="description"?"shortText":"field_"+k)}</option>)}
    </select></label>
    {error&&(!report||!page)?<button onClick={()=>reload(v=>v+1)}>{t("spError")}</button>:!report?<Loading compact/>:<>
      {selectedText&&group&&<>
        <button onClick={()=>filter()}>← {t("spBack")}</button>
        <strong>{group.value||t("spMissing")} · {amount(group.amount)}</strong>
        <SpendFlow historyTitle={t("lineTrend")} history={report.history} currency={iso}
          transition={commit=>commit()} summary={plots=>plots}
          distribution={{title:t("supplier"),items:false,single:false,choose:chooseMode,preferred:mode,
            format:v=>amount(String(v)),visit:i=>props.vendor(report.suppliers[i].code,report.suppliers[i].archived),
            rows:report.suppliers.map((r,index)=>({index,label:r.name,value:Number(r.amount)}))}}/>
        <strong>{t("supplier")} · {report.suppliers.length}</strong>
        <div className="pp-groups">{report.suppliers.map(r=>
          <button key={r.code} onClick={()=>props.vendor(r.code,r.archived)}>
            <span>{r.code} · {r.name} ↗ <small>{t("historyOrders",{count:r.orders})}</small></span>
            <b>{amount(r.amount)}</b>
          </button>)}</div>
      </>}
      {!selectedText&&<>
      {all.length>10&&<input name="group-search" type="search" aria-label={t("search")} placeholder={t("search")} value={search} onChange={e=>{find(e.target.value);extend(40);}}/>}
      {textMode && matches.length>0 && <SpendFlow history={[]} currency={iso} transition={commit=>commit()}
        summary={plots=>plots} distribution={{title:t("shortText"),items:true,single:false,preferred:mode,choose:chooseMode,
          format:v=>amount(String(v)),visit:i=>filter(matches[i]),
          rows:matches.map((g,index)=>({index,label:g.value||t("spMissing"),value:Number(g.amount),note:t("historyLines",{count:g.lines})}))}}/>}
      {!!queryText&&!matches.length&&<small role="status">{t("empty")}</small>}
      <div className="pp-groups" key={field+queryText}>{matches.slice(0,limit).map((g,i)=>
        <button key={i} aria-pressed={group?.value===g.value&&group.source===g.source} onClick={()=>filter(g)}>
          {!props.unclassified&&peak>0&&<i aria-hidden className="group-meter" style={{width:Math.abs(Number(g.amount))*100/peak+"%"}}/>}
          <span>{[g.source,g.value||t("spMissing"),g.label].filter(Boolean).join(" · ")||"—"} <small>({g.lines})</small></span><b>{amount(g.amount)}</b>
        </button>)}
        <More total={matches.length} shown={Math.min(limit,matches.length)} disabled={false} load={()=>extend(n=>n+40)}/>
      </div>
      {group&&!props.unclassified&&<strong>{group.value||t("spMissing")} · {amount(group.amount)}</strong>}
      {group&&<button onClick={()=>filter()}>← {t("spBack")}</button>}
      </>}
      {props.unclassified&&<>
        <div className="pp-counts" aria-live="polite">
          {group&&<strong>{[group.source,group.value||t("spMissing")].filter(Boolean).join(" · ")}</strong>}
          {withoutItem>0&&<span>{t("spWithoutItem")} <b>{withoutItem.toLocaleString(i18n.language)}</b></span>}
          {count>withoutItem&&<span>{t("spWithItem")} <b>{(count-withoutItem).toLocaleString(i18n.language)}</b></span>}
        </div>
        {field==="materialGroup"&&group&&!group.value&&<p>{t("spNoGroup")}</p>}
      </>}
      {props.unclassified && field==="materialGroup"&&group?.value&&data?.writable&&<>
        {!active.length?<p>{t("spNoTarget")}</p>:<>
        {suggested&&<button aria-pressed={suggested.id===leaf} className="pp-suggestion" type="button" disabled={busy}
          onClick={()=>select(suggested.id===leaf?"":suggested.id)}>
          {t("spMatch")}<small>{suggested.name}</small>
        </button>}
        <label>{t("spAssign")} · {group.source} / {group.value}
          <select name="target-subcategory" value={leaf} onChange={e=>select(e.target.value)}>
            <option value="">{t("spChoose")}</option>
            {active.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </label>
        <small>{t("spRule")}</small>
        <button className="primary" disabled={busy||!target} onClick={async()=>{
          if(window.confirm(t("spRule")+"\n"+group.source+" · "+group.value+" → "+target?.name+" ?")&&
            await load({kind:"add",source:group.source,group:group.value,leaf}))refresh();
        }}>{t("spApply")}</button>
        </>}
      </>}
      <strong>{t("spRows")} · {count}</strong>
      {loading&&!page&&<Loading compact/>}
      {report.details.map(r=><details key={r.line_id}>
        <summary>{r.order_number} / {r.line_no} · {r.vendor} · <b>{amount(r.amount)}</b></summary>
        <p>{r.description}</p>
        {r.material?<button onClick={()=>props.jump(r.material!)}>{t("item")} · {r.material} ↗</button>:
          r.source_item?<span>{r.source_item}</span>:<ItemMatch line={r.line_id} demo={false} organization={organization} expectedUser={expectedUser} refresh={async()=>refresh()}/>}
      </details>)}
      {(error||(page+1)*25<count)&&<More shown={report.details.length} total={count} disabled={loading} error={error}
        load={()=>{wait(true);if(error)reload(v=>v+1);else show(page+1);}}/>}
    </>}
  </section>;
}
