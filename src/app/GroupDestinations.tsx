import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {destinations} from "./spend-classification";
import type {Segment} from "../db/segments";
import type {Assignment,GroupRow,assignGroups} from "../db/group-destinations";
import {Loading} from "./Loading";

type Impact=Awaited<ReturnType<typeof assignGroups>>;
type Props={initial?:{node:string};organization:string;expectedUser:string;nodes:Segment[];refresh:()=>void};
const key=(r:GroupRow)=>JSON.stringify([r.source,r.code]);

export function GroupDestinations({initial,organization,expectedUser,nodes,refresh}:Props){
  const {t}=useTranslation();
  const [data,set]=useState<{groups:GroupRow[];impact?:Impact;writable:boolean}>();
  const [selection,choose]=useState<string[]>([]);
  const [query,filter]=useState("");
  const [target,pick]=useState("");
  const [status,tell]=useState("");
  const [busy,lock]=useState(false);
  const [preview,review]=useState<Impact>();
  const paths=destinations(nodes);
  const groups=data?.groups??[];
  const selected=groups.filter(g=>selection.includes(key(g)));
  const label=(g:GroupRow)=>paths.find(p=>p.id===g.leaf)?.name??t("unclassified");
  const [node,restrict]=useState(initial?.node);
  useEffect(()=>{
    restrict(initial?.node);
    if(initial){choose([]);review(undefined);filter("");pick("");}
  },[initial]);
  const visible=groups.filter(g=>(!node||g.leaf===node)&&[g.source,g.code,g.label,label(g)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const all=visible.length>0&&visible.every(g=>selection.includes(key(g)));
  async function load(change?:Assignment,signal?:AbortSignal){
    lock(true);tell("");
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:signal??AbortSignal.timeout(30000),body:JSON.stringify({organization,expectedUser,action:"spendSettings",section:"destinations",change})});
      if(!response.ok)throw Error();
      const result=await response.json();
      if(signal?.aborted)return;
      set(result);
      if(change?.confirm){choose([]);review(undefined);tell("mapSaved25");refresh();}
      else review(result.impact);
    }catch{if(!signal?.aborted){review(undefined);tell("mapError25");}}
    finally{if(!signal?.aborted)lock(false);}
  }
  useEffect(()=>{
    const c=new AbortController();void load(undefined,c.signal);return ()=>c.abort();
  },[organization,expectedUser]);
  return <section className="erp-assign">
    {node&&<button type="button" ref={el=>{if(el&&initial&&busy)el.scrollIntoView({block:"nearest"});}}
      onClick={()=>restrict(undefined)}>{paths.find(p=>p.id===node)?.name} ×</button>}
    <small>{t("mapGuide25")}</small>
    {status&&<strong role="status">{t(status)} {status==="mapError25"&&<button onClick={()=>{choose([]);void load();}}>{t("refreshData")}</button>}</strong>}
    {busy&&<Loading compact/>}
    {data&&<>
      <input name="mapping-search" type="search" placeholder={t("mapSearch25")} aria-label={t("mapSearch25")} value={query} onChange={e=>filter(e.target.value)}/>
      {data.writable&&<div className="assign-controls">
        <label><input name="mapping-all" type="checkbox" checked={all} disabled={busy||!visible.length}
          onChange={()=>{choose(all?selection.filter(k=>!visible.some(g=>key(g)===k)):[...new Set([...selection,...visible.map(key)])]);review(undefined);}}/>
          {t("mapVisible25")} · {selection.length} / {groups.length}</label>
        <select name="mapping-target" disabled={busy} value={target} aria-label={t("mapTarget25")} onChange={e=>{pick(e.target.value);review(undefined);}}>
          <option value="">{t("mapTarget25")}</option>
          {paths.filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="primary" disabled={!selected.length||selected.length>500||!target||busy}
          onClick={()=>void load({kind:"assign",target,groups:selected.map(({source,code,leaf})=>({source,code,leaf})),confirm:preview?.signature})}>
          {t(preview?"mapConfirm25":"mapPreview25")}</button>
      </div>}
      {selection.length>500&&<small role="alert">{t("mapMax25")}</small>}
      {preview&&<aside role="status">
        <strong>{paths.find(p=>p.id===target)?.name}</strong>
        <p>{t("mapImpact25",{items:preview.items,rules:preview.rules,kept:preview.protected})}</p>
        <small>{t("mapSafe25")}</small>
        {selected.map(g=><div key={key(g)}>{g.source} · {g.code} — {label(g)}</div>)}
      </aside>}
      {!visible.length&&<p>{t("segmentNone")}</p>}
      <div className="assign-rows">{visible.map(g=><label key={key(g)}>
        {data.writable&&<input name="mapping-group" type="checkbox" disabled={busy} checked={selection.includes(key(g))}
          onChange={e=>{choose(e.target.checked?[...selection,key(g)]:selection.filter(k=>k!==key(g)));review(undefined);tell("");}}/>}
        <span><strong>{[g.source,g.code,g.label].filter(Boolean).join(" · ")}</strong>
          <small>{g.sites} {t("plants")} · {g.lines} {t("orderLines")}{g.manual&&" · "+t("mapManual25")}</small></span>
        <span>{label(g)}</span>
      </label>)}</div>
    </>}
  </section>;
}
