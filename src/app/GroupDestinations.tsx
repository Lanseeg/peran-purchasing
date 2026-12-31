import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {destinations} from "./spend-classification";
import type {Segment} from "../db/segments";
import type {Assignment,GroupRow,assignGroups} from "../db/group-destinations";
import {BranchPicker} from "./BranchPicker";
import {Check,FolderInput,Info,LoaderCircle,X} from "lucide-react";
import {Loading} from "./Loading";

type Impact=Awaited<ReturnType<typeof assignGroups>>;
type Props={initial?:{node:string};organization:string;expectedUser:string;nodes:Segment[];refresh:()=>void};
const key=(r:GroupRow)=>JSON.stringify([r.source,r.code]);

export function GroupDestinations({initial,organization,expectedUser,nodes,refresh}:Props){
  const {t,i18n}=useTranslation();
  const [data,set]=useState<{groups:GroupRow[];impact?:Impact;writable:boolean}>();
  const [selection,choose]=useState<string[]>([]);
  const [query,filter]=useState("");
  const [target,pick]=useState("");
  const [status,tell]=useState("");
  const [busy,lock]=useState(false);
  const [preview,review]=useState<Impact>();
  const paths=destinations(nodes);
  const groups=data?.groups??[];
  const keys=new Set(selection);
  const selected=groups.filter(g=>keys.has(key(g)));
  const destination=paths.find(p=>p.active&&p.id===target);
  const label=(g:GroupRow)=>paths.find(p=>p.id===g.leaf)?.name??t("unclassified");
  const [node,restrict]=useState(initial?.node);
  useEffect(()=>{
    restrict(initial?.node);
    if(initial){choose([]);review(undefined);filter("");pick("");}
  },[initial]);
  const visible=groups.filter(g=>(!node||g.leaf===node)&&[g.source,g.code,g.label,label(g)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const visibleCount=visible.filter(g=>keys.has(key(g))).length;
  const all=visible.length>0&&visibleCount===visible.length;
  const hidden=selected.length-visibleCount;
  const lines=selected.reduce((sum,g)=>sum+g.lines,0);
  const valid=!!destination&&selected.length>0&&selected.length<=500;
  function assign(confirm?:string){
    if(!valid||busy)return;
    void load({kind:"assign",target,groups:selected.map(({source,code,leaf})=>({source,code,leaf})),confirm});
  }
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
    {!data?.writable&&<small>{t("mapGuide25")}</small>}
    {status&&<strong role="status">{t(status)} {status==="mapError25"&&<button onClick={()=>{choose([]);void load();}}>{t("refreshData")}</button>}</strong>}
    {busy&&!data&&<Loading compact/>}
    {data&&<>
      <input name="mapping-search" type="search" placeholder={t("mapSearch25")} aria-label={t("mapSearch25")} value={query} onChange={e=>filter(e.target.value)}/>
      {data.writable&&<div className="assign-controls">
        <button type="button" className="map-help" aria-label={t("mapGuide25")}><Info size={16}/><span role="tooltip">{t("mapGuide25")}</span></button>
        <label><input ref={el=>{if(el)el.indeterminate=visibleCount>0&&!all;}} name="mapping-all" type="checkbox" checked={all} disabled={busy||!visible.length}
          onChange={()=>{choose(all?selection.filter(k=>!visible.some(g=>key(g)===k)):[...new Set([...selection,...visible.map(key)])]);review(undefined);}}/>
          {t("mapVisible25")} ({visible.length})</label>
        <BranchPicker nodes={nodes} value={target} disabled={busy} onPick={id=>{pick(id);review(undefined);tell("");}}/>
        <div className="map-tally">
          <b aria-live="polite">{t("mapTally",{groups:selected.length,lines:lines.toLocaleString(i18n.language)})}</b>
          {selected.length>0&&<button type="button" disabled={busy} aria-label={t("mapClear")} title={t("mapClear")}
            onClick={()=>{choose([]);review(undefined);}}><X size={15}/></button>}
          {!preview&&<button type="button" className="primary" title={t("mapPreview25")} aria-label={t("mapPreview25")}
            disabled={!valid||busy} aria-busy={busy} onClick={()=>assign()}>
            {busy?<LoaderCircle className="sp-save-spinner" size={18}/>:<FolderInput size={18}/>}
          </button>}
        </div>
      </div>}
      {hidden>0&&<small role="status">{t("mapHidden",{count:hidden})}</small>}
      {selection.length>500&&<small role="alert">{t("mapMax25")}</small>}
      {preview&&destination&&<aside role="status">
        <strong>{destination.name}</strong>
        <p>{t("mapImpact25",{items:preview.items,rules:preview.rules,kept:preview.protected})}</p>
        <small>{t("mapSafe25")}</small>
        <div className="map-review">{selected.map(g=><div key={key(g)}>{g.source} · {g.code} — {label(g)}</div>)}</div>
        <div className="map-actions">
          <button type="button" disabled={busy} onClick={()=>review(undefined)}>{t("cancel")}</button>
          <button type="button" className="primary" disabled={busy||!valid} aria-busy={busy} onClick={()=>assign(preview.signature)}>
            {busy?<LoaderCircle className="sp-save-spinner" size={17}/>:<Check size={17}/>}{t("mapConfirm25")}
          </button>
        </div>
      </aside>}
      {!visible.length&&<p>{t("segmentNone")}</p>}
      <div className="assign-rows">{visible.map(g=><label key={key(g)}>
        {data.writable&&<input name="mapping-group" type="checkbox" disabled={busy} checked={keys.has(key(g))}
          onChange={e=>{choose(e.target.checked?[...selection,key(g)]:selection.filter(k=>k!==key(g)));review(undefined);tell("");}}/>}
        <span><strong>{[g.source,g.code,g.label].filter(Boolean).join(" · ")}</strong>
          <small>{g.sites} {t("plants")} · {g.lines} {t("orderLines")}{g.manual&&" · "+t("mapManual25")}</small></span>
        <span>{label(g)}</span>
      </label>)}</div>
    </>}
  </section>;
}
