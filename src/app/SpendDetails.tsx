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

import {ArrowLeft,ArrowDown,ArrowUp,Folder,FolderOpen,ChevronRight,FolderInput,Info,Workflow,X} from "lucide-react";

function BranchPicker({nodes,value,onPick}:{nodes:Segment[];value:string;onPick:(id:string)=>void}){
  const {t}=useTranslation();
  const [folder,enter]=useState("");
  const ref=useRef<HTMLDetailsElement>(null);
  const paths=destinations(nodes).filter(p=>p.active);
  const usable=new Set(paths.map(p=>p.id));
  const parent=(n:Segment)=>n.treeParent||n.parent||"";
  const children=nodes.filter(n=>usable.has(n.id)&&parent(n)===folder).sort((a,b)=>a.name.localeCompare(b.name));
  const parents=new Set(nodes.filter(n=>usable.has(n.id)).map(parent));
  const here=nodes.find(n=>n.id===folder);
  function accept(id:string){onPick(id);if(ref.current)ref.current.open=false;}
  return <details className="sp-folders" ref={ref} onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.open=false;}}>
    <summary><FolderOpen size={16}/>{paths.find(p=>p.id===value)?.name??t("spChoose")}</summary>
    {here&&<div><button type="button" aria-label={t("spUp")} title={t("spUp")} onClick={()=>enter(parent(here))}><ArrowLeft size={16}/></button>
      <button type="button" onClick={()=>accept(folder)}>{t("spHere")} · {paths.find(p=>p.id===folder)?.name}</button></div>}
    <section>{children.map(n=><div key={n.id}>
      <button type="button" aria-pressed={n.id===value} title={t("spChoose")} onClick={()=>accept(n.id)}>
        <Folder size={17} fill="currentColor"/>{n.name}</button>
      {parents.has(n.id)&&<button type="button" title={t("spOpenFolder")+" · "+n.name} aria-label={t("spOpenFolder")+" · "+n.name}
        onClick={()=>enter(n.id)}><ChevronRight size={17}/></button>}
    </div>)}</section>
  </details>;
}

function FallbackEditor(props:Access & {row:Report["details"][number];nodes:Segment[];close:()=>void}){
  const {row,nodes,close}=props;
  const {t}=useTranslation();
  const {load,data,busy,failed}=useSettings(props,"rules",false);
  const [by,mode]=useState("vendor");
  const [phrase,edit]=useState("");
  const [leaf,pick]=useState("");
  const [last,remember]=useState("");
  const change={kind:"fallback",by,line:row.line_id,phrase:by==="text"?phrase:"",leaf};
  const key=JSON.stringify(change);
  const preview=last===key?data?.preview:undefined;
  const name=destinations(nodes).find(n=>n.id===leaf)?.name;
  return <section className="sp-fallback">
    <strong>{row.src} · {row.vendor}</strong>
    <div><button aria-pressed={by==="vendor"} onClick={()=>mode("vendor")}>{t("supplier")}</button>
      <button aria-pressed={by==="text"} onClick={()=>mode("text")}>{t("shortText")}</button>
      <button title={t("spCloseRule")} aria-label={t("spCloseRule")} onClick={close}><X size={16}/></button></div>
    {by==="text"&&<label>{t("spPhrase")}<input name="phrase" maxLength={160} value={phrase} onChange={e=>edit(e.target.value)}/></label>}
    <BranchPicker nodes={nodes} value={leaf} onPick={pick}/>
    <small>{t("spFallbackHelp")}</small>
    {failed&&<p role="alert">{t("spError")}</p>}
    {preview&&<p role="status">{preview.matches?t("spImpact",{matches:preview.matches,replaced:preview.replaced}):t("spNoImpact")} → {name}</p>}
    <button className="primary" disabled={busy||!name||(by==="text"&&phrase.trim().length<2)||preview?.matches===0}
      onClick={async()=>{
        remember(key);
        if(!await load({...change,confirm:preview?.signature}))remember("");
        else if(preview)props.refresh();
      }}>{t(preview?"spApply":"mapPreview25")}</button>
  </section>;
}

type Access={organization:string;expectedUser:string;refresh:()=>void};
type Settings=Awaited<ReturnType<typeof spendSettings>>;
function useSettings({organization,expectedUser}:Access,section:"rules"|"rates",enabled=true){
  const [data,set]=useState<Settings>();
  const [failed,fail]=useState(false);
  const [busy,lock]=useState(enabled);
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
      <div>{data.rules.map(r=><p key={r.id}>{r.automatic && <strong>{t("sapAutomatic")} · </strong>}{r.vendor?t("supplier")+" · ":r.text?t("shortText")+" · ":""}{r.line?t("spSingleLine"):r.source} · {r.group} → {labels.find(n=>n.id===r.leaf)?.name}
        {data.writable&&<button disabled={busy} onClick={async()=>{
          if(window.confirm(t("spRemove")+" · "+r.group+" ?")&&await load({kind:"remove",id:r.id}))refresh();
        }}>{t("spRemove")}</button>}</p>)}</div>
    </details>}
  </section>;
}

export function SpendDetails(props:Access & {back?:()=>void;slice:Slice;iso:string;currency:string;nodes:Segment[];unclassified:boolean;vendor:(code:string,archived:boolean)=>void;jump:(code:string)=>void}){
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
  const [selected,check]=useState<string[]>([]);
  const [editor,openEditor]=useState("");
  const [term,type]=useState("");
  const [q,searchFor]=useState("");
  const [sort,order]=useState("order");
  const [desc,reverse]=useState(false);
  useEffect(()=>{
    if(term.trim()===q)return;
    const timer=setTimeout(()=>{searchFor(term.trim());filter();set(undefined);},270);
    return ()=>clearTimeout(timer);
  },[term,q]);
  const [ruleMode,switchMode]=useState(false);
  const individual=props.unclassified&&data?.writable&&!ruleMode;
  const [page,show]=useState(0);
  const [loading,wait]=useState(false);
  const [report,set]=useState<Omit<Report,"details">&{details:Report["details"][number][]}>();
  const [error,fail]=useState(false);
  const [retry,reload]=useState(0);
  const {basis}=slice;
  const query=JSON.stringify({action:"purchasing",organization,expectedUser,currency:props.currency,
    slice:{...slice,basis,summaryOnly:true,drill:{iso,field,page,search:q,sort,desc,value:group?.value,source:group?.source}}});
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
    openEditor("");check([]);pick(g);show(0);select("");fail(false);}
  const chosen=report?.details.filter(r=>selected.includes(r.line_id))??[];
  const subtotal=amount(String(chosen.reduce((sum,r)=>sum+Number(r.amount),0)));
  return <section ref={lines} className="pp-lines">
    {failed&&<button onClick={()=>void load()}>{t("spError")}</button>}
    <div className={props.unclassified?"sp-classify-bar":undefined}>
      {props.unclassified&&<button type="button" className="sp-tip" aria-label={t(ruleMode?"spGuide":"spLineScope")}>
        <Info size={16}/><span role="tooltip">{t(ruleMode?"spGuide":"spLineScope")}</span></button>}
      <label>{t("spGroup")}<select name="group-field" value={field} disabled={ruleMode} onChange={e=>{set(undefined);by(e.target.value);find("");extend(40);filter();}}>
        {["materialGroup","vendor","item","description","costCenter","buyerGroup","company","purchOrg","docType","account","storage"].map(k=>
          <option key={k} value={k}>{t(k==="description"?"shortText":"field_"+k)}</option>)}
      </select></label>
      {props.unclassified&&<>
        {data?.writable&&<button type="button" title={t(ruleMode?"spByLine":"spByGroup")} aria-pressed={ruleMode} disabled={busy}
          onClick={()=>{
            if(field!=="materialGroup"){set(undefined);by("materialGroup");find("");filter();}
            openEditor("");check([]);select("");switchMode(!ruleMode);
          }}>{t(ruleMode?"spByLine":"spByGroup")}</button>}
        <button type="button" aria-label={t(group?"spBack":"spReturn")} title={t(group?"spBack":"spReturn")}
          onClick={()=>group?filter():props.back?.()}><ArrowLeft size={17}/></button>
      </>}
    </div>
    {props.unclassified&&<div className="sp-classify-bar">
      <input type="search" name="line-search" maxLength={160} placeholder={t("spFindLines")} aria-label={t("spFindLines")} value={term} onChange={e=>type(e.target.value)}/>
      <select name="line-sort" aria-label={t("spSort")} value={sort} onChange={e=>{order(e.target.value);show(0);check([]);openEditor("");set(undefined);}}>
        {["order","vendor","amount","description"].map((k,i)=><option key={k} value={k}>{t(["spOrderNo","supplier","spLineAmount","shortText"][i])}</option>)}
      </select>
      <button title={t("spSort")} aria-label={t("spSort")} onClick={()=>{reverse(!desc);show(0);check([]);openEditor("");set(undefined);}}>{desc?<ArrowDown size={16}/>:<ArrowUp size={16}/>}</button>
    </div>}
    {props.unclassified&&data&&!data.writable&&<small>{t("spViewer")}</small>}
    {error&&(!report||!page)?<button onClick={()=>reload(v=>v+1)}>{t("spError")}</button>:!report?<Loading compact/>:<>
      {selectedText&&group&&<>
        {!props.unclassified&&<button onClick={()=>filter()}>← {t("spBack")}</button>}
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
      {!props.unclassified&&all.length>10&&<input name="group-search" type="search" aria-label={t("search")} placeholder={t("search")} value={search} onChange={e=>{find(e.target.value);extend(40);}}/>}
      {textMode && matches.length>0 && <SpendFlow history={[]} currency={iso} transition={commit=>commit()}
        summary={plots=>plots} distribution={{title:t("shortText"),items:true,single:false,preferred:mode,choose:chooseMode,
          format:v=>amount(String(v)),visit:i=>filter(matches[i]),
          rows:matches.map((g,index)=>({index,label:g.value||t("spMissing"),value:Number(g.amount),note:t("historyLines",{count:g.lines})}))}}/>}
      {!!queryText&&!matches.length&&<small role="status">{t("empty")}</small>}
      <div className="pp-groups" key={field+queryText}>{matches.slice(0,limit).map((g,i)=>
        <button key={i} aria-pressed={group?.value===g.value&&group.source===g.source} onClick={()=>filter(group?.value===g.value&&group.source===g.source?undefined:g)}>
          {!props.unclassified&&peak>0&&<i aria-hidden className="group-meter" style={{width:Math.abs(Number(g.amount))*100/peak+"%"}}/>}
          <span>{[g.source,g.value||t("spMissing"),g.label].filter(Boolean).join(" · ")||"—"} <small>({g.lines})</small></span><b>{amount(g.amount)}</b>
        </button>)}
        <More total={matches.length} shown={Math.min(limit,matches.length)} disabled={false} load={()=>extend(n=>n+40)}/>
      </div>
      {group&&!props.unclassified&&<strong>{group.value||t("spMissing")} · {amount(group.amount)}</strong>}
      {group&&!props.unclassified&&<button onClick={()=>filter()}>← {t("spBack")}</button>}
      </>}
      {props.unclassified&&<>
        <div className="pp-counts" aria-live="polite">
          {group&&<strong>{[group.source,group.value||t("spMissing")].filter(Boolean).join(" · ")}</strong>}
          {withoutItem>0&&<span>{t("spWithoutItem")} <b>{withoutItem.toLocaleString(i18n.language)}</b></span>}
          {count>withoutItem&&<span>{t("spWithItem")} <b>{(count-withoutItem).toLocaleString(i18n.language)}</b></span>}
        </div>
        {ruleMode&&((group&&!group.value)||!all.some(g=>!!g.value))&&<p>{t("spNoGroup")}</p>}
      </>}
      {ruleMode && field==="materialGroup"&&group?.value&&data?.writable&&<>
        {!active.length?<p>{t("spNoTarget")}</p>:<>
        {suggested&&<button aria-pressed={suggested.id===leaf} className="pp-suggestion" type="button" disabled={busy}
          onClick={()=>select(suggested.id===leaf?"":suggested.id)}>
          {t("spMatch")}<small>{suggested.name}</small>
        </button>}
        <div>{t("spAssign")} · {group.source} / {group.value}
          <BranchPicker nodes={nodes} value={leaf} onPick={select}/>
        </div>
        <small>{t("spRule")}</small>
        <button className="primary" disabled={busy||!target} onClick={async()=>{
          if(window.confirm(t("spRule")+"\n"+group.source+" · "+group.value+" → "+target?.name+" ?")&&
            await load({kind:"add",source:group.source,group:group.value,leaf}))refresh();
        }}>{t("spApply")}</button>
        </>}
      </>}
      <strong>{t("spRows")} · {count}</strong>
      {individual&&report.details.some(r=>!r.mg?.trim())&&<small><Workflow size={14}/> {t("spFallback")}</small>}
      {loading&&!page&&<Loading compact/>}
      {individual&&report.details.length>0&&<div className="sp-assign-lines">
        <label><input type="checkbox" name="check-loaded" disabled={busy||loading||report.details.length>500}
          checked={chosen.length===report.details.length}
          onChange={e=>check(e.target.checked?report.details.map(r=>r.line_id):[])}/>
          {t("spLoaded")} ({report.details.length})</label>
        {!active.length?<p>{t("spNoTarget")}</p>:<>
          <BranchPicker nodes={nodes} value={leaf} onPick={select}/>
          <b>{chosen.length} · {subtotal}</b>
          <button type="button" className="primary" title={t("spAssignNow")} aria-label={t("spAssignNow")} disabled={busy||loading||!target||!chosen.length||term.trim()!==q} onClick={async()=>{
            if(!target||!window.confirm(t("spLineScope")+"\n"+chosen.length+" · "+subtotal+" → "+target.name+" ?"))return;
            if(await load({kind:"lines",ids:chosen.map(r=>r.line_id),leaf})){check([]);refresh();}
          }}><FolderInput size={18}/></button>
        </>}
      </div>}
      {report.details.map(r=><div key={r.line_id} className={individual?"sp-assign-row":undefined}>
        {individual&&<input name="line-choice" type="checkbox" aria-label={r.order_number+" / "+r.line_no+" · "+r.vendor}
          checked={selected.includes(r.line_id)} disabled={busy||(!selected.includes(r.line_id)&&selected.length>=500)}
          onChange={e=>check(e.target.checked?[...selected,r.line_id]:selected.filter(id=>id!==r.line_id))}/>}
        <details>
        <summary>{r.order_number} / {r.line_no} · {r.vendor} · <b>{amount(r.amount)}</b>{individual&&r.description&&<small style={{display:"block"}}>{r.description}</small>}</summary>
        {!individual&&<p>{r.description}</p>}
        {r.material?<button onClick={()=>props.jump(r.material!)}>{t("item")} · {r.material} ↗</button>:
          r.source_item?<span>{r.source_item}</span>:<ItemMatch line={r.line_id} demo={false} organization={organization} expectedUser={expectedUser} refresh={async()=>refresh()}/>}
      </details>
      {individual&&!r.mg?.trim()&&<button type="button" className="sp-rule-icon" title={t("spFallback")} aria-label={t("spFallback")+" · "+r.order_number}
        aria-expanded={editor===r.line_id} onClick={()=>openEditor(editor===r.line_id?"":r.line_id)}><Workflow size={17}/></button>}
      {individual&&editor===r.line_id&&<FallbackEditor {...props} row={r} close={()=>openEditor("")}/>}
      </div>)}
      {(error||(page+1)*25<count)&&<More shown={report.details.length} total={count} disabled={loading} error={error}
        load={()=>{wait(true);if(error)reload(v=>v+1);else show(page+1);}}/>}
    </>}
  </section>;
}
