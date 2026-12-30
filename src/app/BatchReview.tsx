import {ImportStep} from "./ImportStep";
import {mapped} from "../imports/models.ts";
import {LoaderCircle} from "lucide-react";
import {Loading} from "./Loading";
import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import type {Batch,Simulation} from "../db/batches";
import type {InputRow,Issue} from "../imports/batch";
import type {Profile} from "../imports/models";

export type Draft={orderExamples?:string[];newSite?:import("../imports/site").ImportSite;profile:Profile;rows:InputRow[];duplicates:number[];issues:Issue[]};
export type Access={organization:string;user:string;refresh:()=>void};
type Run={id:string;name:string;site:string;source_key:string;revision:number;created_at:string;
  reversed_at:string|null;summary:Simulation["summary"]};
async function call(a:Access,body:{undo?:string;batch?:Batch}){
  const payload={action:"batch",organization:a.organization,expectedUser:a.user,...body};
  let json=JSON.stringify(payload);
  if(body.batch && json.length>500000 && typeof CompressionStream!=="undefined"){
    const stream=new Blob([JSON.stringify(body.batch)]).stream().pipeThrough(new CompressionStream("gzip"));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    let binary="";
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    json=JSON.stringify({...payload,batch:undefined,compressed:btoa(binary)});
  }
  const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
    body:json});
  if(res.status===413) throw Error("payload");
  const result=await res.json();
  if(!res.ok) throw Error(result.issue??"blocked");
  return result;
}
function Totals({summary:s}:{summary:Simulation["summary"]}){
  const {t,i18n}=useTranslation();
  const volume=(n:number)=>n.toLocaleString(i18n.language);
  const changes=Object.entries(s.totals);
  const catalog=["addedSites","addedSuppliers","addedItems","addedGroups"] as const;
  const flags=["deleted","returns","uncoded"] as const;
  const counts=["created","updated","same","linked","duplicates"] as const;
  const total=counts.reduce((sum,k)=>sum+s[k],0);
  return <section className="batch-overview">
    {s.sourceEuro!=null && <div className="batch-euro">{t("sapEUR")}
      <strong>{Number(s.sourceEuro).toLocaleString(i18n.language,{minimumFractionDigits:2,maximumFractionDigits:2})} EUR</strong>
    </div>}
    {s.newSite && <p>{t("batch_siteNew")} · {s.newSite}</p>}
    {!!total&&<div className="batch-strip" aria-hidden="true">{counts.map(k=>
      <i key={k} style={{width:100*s[k]/total+"%"}}/>)}</div>}
    <div className="batch-totals">{counts.map(k=>
      <span key={k}>{t("batch_"+k)}<b>{volume(s[k])}</b></span>)}</div>
    {[catalog,flags].map((group,i)=>group.some(k=>s[k])?<div key={i}>
      <strong>{t(i?"spFlags":"spCatalog")}</strong>
      <div className="batch-totals">{group.map(k=>s[k]?<span key={k}>{t("sap_"+k)}<b>{volume(s[k])}</b></span>:null)}</div>
    </div>:null)}
    {!!s.routes?.length&&<details className="batch-targets">
      <summary>{t("groupLinks25")} · {volume(s.routes.length)}</summary>
      {s.routes.map(([code,path])=><p key={code}><b>{code}</b> → {path}</p>)}
    </details>}
    {!!s.repeatedGroups?.length && <details className="batch-targets">
      <summary>{t("repeatCode")} · {volume(s.repeatedGroups.length)}</summary>
      <p>{t("pathHelp")}</p>
      <small>{s.repeatedGroups.join(", ")}</small>
    </details>}
    {s.classification && <div>
      <strong>{t("sapAutomatic")}</strong>
      <div className="batch-totals">
        <span>{t("sapNewRules")}<b>{volume(s.classification.groups.length)}</b></span>
        <span>{t("sapAutoLines")}<b>{volume(s.classification.lines)}</b></span>
        <span>{t("sapCovered")}<b>{volume(s.classification.preserved)}</b></span>
        <span>{t("sapNoGroup")}<b>{volume(s.classification.missing)}</b></span>
      </div>
      {!!s.classification.outside && <p>{t("sapOutside")} <strong>{volume(s.classification.outside)}</strong></p>}
      {!!s.classification.groups.length && <details className="batch-targets">
        <summary>{t("sapTargets")}</summary>
        <table><thead><tr><th>{t("field_materialGroup")}</th><th>{t("sapPath")}</th><th>{t("spRows")}</th></tr></thead>
          <tbody>{s.classification.groups.map(g=><tr key={g.group}>
            <th scope="row">{g.group}</th><td>{g.destination}</td><td>{volume(g.lines)}</td>
          </tr>)}</tbody></table>
      </details>}
    </div>}
    {!!s.uncoded && <p>{t("spRawLines")}</p>}
    {!!changes.length&&<table><thead><tr><th>{t("field_currency")}</th><th>{t("batch_delta")}</th></tr></thead>
      <tbody>{changes.sort(([a],[b])=>a.localeCompare(b)).map(([iso,amount])=><tr key={iso}>
        <th scope="row">{iso}</th><td>{Number(amount).toLocaleString(i18n.language,{signDisplay:"exceptZero",minimumFractionDigits:2,maximumFractionDigits:6})}</td>
      </tr>)}</tbody></table>}
  </section>;
}
export function ImportHistory(a:Access){
  const {t,i18n}=useTranslation();
  const [runs,set]=useState<Run[]>([]);
  const [admin,allow]=useState(false);
  const [error,fail]=useState(false);
  const [busy,lock]=useState(true);
  async function load(undo?:string){
    lock(true);fail(false);
    try {
      const result=await call(a,{undo});
      set(result.runs);allow(result.admin);
      if(undo)a.refresh();
    } catch {fail(true);} finally {lock(false);}
  }
  useEffect(()=>{void load();},[a.organization,a.user]);
  return <section className="batch-review">
    <small>{t("batch_undoNote")}</small>
    {busy?<Loading/>:error?<p role="alert">{t("batch_blocked")}</p>:
      !runs.length&&<p>{t("batch_empty")}</p>}
    {runs.map(r=><details key={r.id}>
      <summary>{r.reversed_at?"↶ "+t("batch_reversed"):"✓"} · {r.site} · {r.source_key} · {r.name} v{r.revision}
        {" · "+new Date(r.created_at).toLocaleString(i18n.language)}</summary>
      <Totals summary={r.summary}/>
      {admin && runs.find(x=>!x.reversed_at)===r && <button disabled={busy} onClick={()=>{
        if(window.confirm(t("batch_undoConfirm")+" "+r.name+" ?"))void load(r.id);
      }}>{t("batch_undo")}</button>}
    </details>)}
  </section>;
}

export function BatchReview({draft:d,id,back,...a}:Access & {back:()=>void;draft:Draft;id?:string}){
  const {t}=useTranslation();
  const [bootstrap,seed]=useState(false);
  const [autoClassify,classify]=useState(false);
  const canClassify=d.profile.map.includes("materialGroup");
  const [stamp,date]=useState("");
  const [choices,choose]=useState<Record<string,string>>({});
  const [result,set]=useState<Simulation>();
  const [busy,lock]=useState(false);
  const [error,fail]=useState("");
  const [changed,dirty]=useState(false);
  const [saved,done]=useState(false);
  const [page,show]=useState(0);
  const [applying,setApplying]=useState(false);
  const [ack,accept]=useState(false);
  async function send(confirm?:string){
    if(!id||!stamp||busy)return;
    lock(true);setApplying(confirm!==undefined);fail("");
    try{
      // Let the button paint before serializing a large workbook.
      if(confirm!==undefined)await new Promise<void>(resolve=>setTimeout(resolve,32));
      const data=await call(a,{batch:{profile:id,newSite:d.newSite,bootstrap,autoClassify,stamp:new Date(stamp).toISOString(),rows:d.rows,choices,confirm}});
      if(data.applied){done(true);a.refresh();}
      else if(data.preview){set(data.preview);dirty(false);accept(false);show(0);}
      else throw Error();
    }catch(e){fail(e instanceof Error && ["stale","stamp","size","layout","payload"].includes(e.message)?e.message:"blocked");dirty(true);}
    finally{lock(false);setApplying(false);}
  }
  const issues=result?.issues??d.issues;
  return <ImportStep stage={saved?"done":"review"}>{saved?<p className="lot-success" role="status">✓ {t("batch_success")}</p>:<section className="batch-review">
    <strong>{d.profile.site} · {d.profile.source} · {d.profile.variant} · {d.rows.length} {t("batch_rows")}</strong>
    {!!d.orderExamples?.length&&<small>{t("field_order")} · {d.orderExamples.join(" · ")}</small>}
    {d.newSite&&<small>{[d.newSite.name,d.newSite.address,d.newSite.postcode,d.newSite.city,d.newSite.country].filter(Boolean).join(" · ")} {d.newSite.latitude!=null&&" · "+t("plantMap")}</small>}
    <button disabled={busy} onClick={back}>← {t("batch_remap")}</button>
    <small>{t(id?"batch_registered":"erpLocal")}</small>
    {!!d.duplicates.length && <details><summary>{t("batch_duplicates")} · {d.duplicates.length}</summary>{d.duplicates.join(", ")}</details>}
    {!!issues.length && <details open><summary>{t("batch_issues")} · {issues.length}</summary>
      {issues.slice(0,40).map((i,j)=><div key={j}>{t("line")} {i.n} · {t("batch_"+i.reason)}
        {i.field && " · "+(i.reason==="vendor"?i.field:t("field_"+i.field))}</div>)}
      {issues.length>40 && <small>{t("batch_limit")}</small>}
    </details>}
    {id && !d.issues.length && <>
      {d.profile.kind==="orders" && <>
        <label className="seed-label"><input type="checkbox" className="sap-seed" disabled={busy} checked={bootstrap}
          onChange={e=>{seed(e.target.checked);set(undefined);dirty(true);accept(false);}}/>{t(mapped(d.profile.map,"item")?"sapCreate":"seedVendors")}</label>
        <label className="seed-label"><input type="checkbox" className="sap-seed" disabled={busy||!canClassify}
          checked={autoClassify} onChange={e=>{classify(e.target.checked);set(undefined);dirty(true);accept(false);}}/>
          {t("sapAutoClassify")}</label>
        <small>{t(canClassify?"sapAutoHelp":"sapAutoMap")}</small>
        {canClassify && (bootstrap||autoClassify) && <small>{t("pathHelp")}</small>}
        <small>{t("sapPolicy")}</small>
      </>}
      <label>{t("batch_stamp")}<input type="datetime-local" disabled={busy} value={stamp} onChange={e=>{
        date(e.target.value);dirty(true);
      }}/></label>
      {!stamp && <small>{t("sapStamp")}</small>}
      <small>{t("batch_consent")}</small>
      {result?.suggestions.filter(s=>choices[s.n]===undefined).slice(0,100).map(s=><label key={s.n}>{t("line")} {s.n} · {s.label}
        <select value={choices[s.n]===undefined?"?":choices[s.n]===""?"-":"+"+choices[s.n]} disabled={busy}
          onChange={e=>{
            const v=e.target.value,next={...choices};
            if(v==="?") delete next[s.n];else next[s.n]=v.slice(1);
            choose(next);dirty(true);
          }}>
          <option value="?">{t("erpReview")}</option>
          <option value="-">{t("batch_unmatched")}</option>
          {s.options.map(c=><option key={c} value={"+"+c}>{c}</option>)}
        </select>
      </label>)}
      {Object.keys(choices).length>0 && <button disabled={busy} onClick={()=>{choose({});dirty(true);}}>{t("poReset")} · {Object.keys(choices).length}</button>}
      {result && result.suggestions.length>100 && <small>{t("sapChoices")}</small>}
      <button className="primary simulate" disabled={busy||!stamp} onClick={()=>send()}>{t("batch_simulate")}</button>
    </>}
    {busy&&!applying&&<Loading label={t("spCheck")}/>}
    {error&&<p role="alert">{t("batch_"+error)}</p>}
    <ImportStep stage={result&&!changed?"preview":"setup"} scroll={false}>
    {result&&!changed&&<>
      <Totals summary={result.summary}/>
      {result.truncated && <small>{t("sapTruncated")}</small>}
      <small>{t("batch_note")}</small>
      <div className="review-list">{result.notes.slice(page*20,page*20+20).map(r=><div key={r.n}>
        <span>{r.n} · {r.label}</span><b>{t("batch_"+r.kind)} {r.before&&r.before+" → "}{r.after}</b>
        {r.details && <details><summary>ERP · {r.details.length}</summary>
          {r.details.map(d=><p key={d.field}>{t("field_"+d.field)} · {d.before && d.before+" → "}{d.after}</p>)}
        </details>}
      </div>)}</div>
      {result.notes.length>20&&<div className="rev-actions">
        <button disabled={!page} onClick={()=>show(page-1)}>←</button>{page+1} / {Math.ceil(result.notes.length/20)}
        <button disabled={(page+1)*20>=result.notes.length} onClick={()=>show(page+1)}>→</button>
      </div>}
      {result.ready?<><label className="batch-confirm"><input disabled={busy} type="checkbox" checked={ack} onChange={e=>accept(e.target.checked)}/>{t("batch_confirm")}</label>
        <button className="primary commit-batch" aria-busy={applying} disabled={!ack||busy} onClick={()=>send(result.signature)}>
          {applying&&<LoaderCircle size={18} aria-hidden/>}<span role="status">{t(applying?"spWait":"batch_apply")}</span>
        </button></>:
        !issues.length&&<p>{t("batch_unchanged")}</p>}
    </>}
    </ImportStep>
  </section>}</ImportStep>;
}
