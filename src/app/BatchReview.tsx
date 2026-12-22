import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import type {Batch,Simulation} from "../db/batches";
import type {InputRow,Issue} from "../imports/batch";
import type {Profile} from "../imports/models";

export type Draft={profile:Profile;rows:InputRow[];duplicates:number[];issues:Issue[]};
export type Access={organization:string;user:string;refresh:()=>void};
type Run={id:string;name:string;site:string;source_key:string;revision:number;created_at:string;
  reversed_at:string|null;summary:Simulation["summary"]};
async function call(a:Access,body:{undo?:string;batch?:Batch}){
  const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"batch",organization:a.organization,expectedUser:a.user,...body})});
  if(res.status===413) throw Error("payload");
  const result=await res.json();
  if(!res.ok) throw Error(result.issue??"blocked");
  return result;
}
function Totals({summary:s}:{summary:Simulation["summary"]}){
  const {t,i18n}=useTranslation();
  return <section className="batch-totals">
    {s.newSite && <span>{t("batch_siteNew")}<b>{s.newSite}</b></span>}
    {(["created","updated","same","linked","duplicates"] as const).map(k=>
      <span key={k}>{t("batch_"+k)}<b>{s[k]}</b></span>)}
    {Object.entries(s.totals).map(([iso,amount])=><span key={iso}>{t("batch_delta")}
      <b>{Number(amount).toLocaleString(i18n.language,{signDisplay:"exceptZero",minimumFractionDigits:2,maximumFractionDigits:6})} {iso}</b>
    </span>)}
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
    {busy?<p role="status">{t("busy")}</p>:error?<p role="alert">{t("batch_blocked")}</p>:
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
  const [stamp,date]=useState("");
  const [choices,choose]=useState<Record<string,string>>({});
  const [result,set]=useState<Simulation>();
  const [busy,lock]=useState(false);
  const [error,fail]=useState("");
  const [changed,dirty]=useState(false);
  const [saved,done]=useState(false);
  const [page,show]=useState(0);
  const [ack,accept]=useState(false);
  async function send(confirm?:string){
    if(!id||!stamp||busy)return;
    lock(true);fail("");
    try{
      const data=await call(a,{batch:{profile:id,stamp:new Date(stamp).toISOString(),rows:d.rows,choices,confirm}});
      if(data.applied){done(true);a.refresh();}
      else if(data.preview){set(data.preview);dirty(false);accept(false);show(0);}
      else throw Error();
    }catch(e){fail(e instanceof Error && ["stale","stamp","size","layout","payload"].includes(e.message)?e.message:"blocked");dirty(true);}
    finally{lock(false);}
  }
  const issues=result?.issues??d.issues;
  if(saved)return <p role="status">{t("batch_success")}</p>;
  return <section className="batch-review">
    <strong>{d.profile.site} · {d.profile.source} · {d.profile.variant} · {d.rows.length} {t("batch_rows")}</strong>
    <button disabled={busy} onClick={back}>← {t("batch_remap")}</button>
    <small>{t(id?"batch_registered":"erpLocal")}</small>
    {!!d.duplicates.length && <details><summary>{t("batch_duplicates")} · {d.duplicates.length}</summary>{d.duplicates.join(", ")}</details>}
    {!!issues.length && <details open><summary>{t("batch_issues")} · {issues.length}</summary>
      {issues.slice(0,40).map((i,j)=><div key={j}>{t("line")} {i.n} · {t("batch_"+i.reason)}
        {i.field && " · "+(i.reason==="vendor"?i.field:t("field_"+i.field))}</div>)}
      {issues.length>40 && <small>{t("batch_limit")}</small>}
    </details>}
    {id && !d.issues.length && <>
      <label>{t("batch_stamp")}<input type="datetime-local" disabled={busy} value={stamp} onChange={e=>{
        date(e.target.value);dirty(true);
      }}/></label>
      <small>{t("batch_consent")}</small>
      {result?.suggestions.map(s=><label key={s.n}>{t("line")} {s.n} · {s.label}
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
      <button className="primary simulate" disabled={busy||!stamp} onClick={()=>send()}>{t("batch_simulate")}</button>
    </>}
    {busy&&<small role="status">{t("authWait")}</small>}
    {error&&<p role="alert">{t("batch_"+error)}</p>}
    {result&&!changed&&<>
      <Totals summary={result.summary}/>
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
      {result.ready?<><label className="batch-confirm"><input type="checkbox" checked={ack} onChange={e=>accept(e.target.checked)}/>{t("batch_confirm")}</label>
        <button className="primary commit-batch" disabled={!ack||busy} onClick={()=>send(result.signature)}>{t("batch_apply")}</button></>:
        !issues.length&&<p>{t("batch_unchanged")}</p>}
    </>}
  </section>;
}
