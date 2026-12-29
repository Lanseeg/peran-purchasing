import {createPortal} from "react-dom";
import {CalendarDays} from "lucide-react";
import {Loading} from "./Loading";
import {useContext,useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChevronLeft,ChevronRight,ClipboardCheck,Search} from "lucide-react";
import type {ReviewRow} from "../db/supplier-review";
import {DeskTools} from "./DeskTools";
import {score} from "./supplier-score";
import {SupplierReview,useReviewChanges} from "./SupplierReview";
import {More,useListPosition} from "./Progressive";

const stages=["all","todo","partial","done"] as const;
type Stage=typeof stages[number];
type Board={years:number[];rows:ReviewRow[]};
const completed=(r:ReviewRow)=>r.grades.replaceAll("-","").length;
const stage=(r:ReviewRow)=>completed(r)===0?"todo":completed(r)===12?"done":"partial";

export function ReviewBoard({writable}:{writable:boolean}){
  const {t,i18n}=useTranslation();
  const {organization,expectedUser,busy,update,plant,period,rememberYear,supplierBar}=useContext(DeskTools);
  const now=new Date().getFullYear();
  const [year,choose]=useState(period??now);
  const [data,set]=useState<Board>();
  const [selected,open]=useState<ReviewRow>();
  const [dirty,protect]=useState(false);
  const [refreshing,wait]=useState(false);
  const [failed,fail]=useState(false);
  const [retry,reload]=useState(0);
  useReviewChanges(()=>reload(v=>v+1));
  const [filter,show]=useState<Stage>("all");
  const [query,search]=useState("");
  const [limit,more]=useState(30);
  const [sort,order]=useState("name");
  const {panel,remember}=useListPosition(data??stages,!!selected);
  useEffect(()=>{
    if(selected)return;
    const controller=new AbortController();
    fail(false);wait(true);set(undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({action:"reviewBoard",organization,expectedUser,plant,year})})
      .then(async res=>{
        if(!res.ok)throw Error();
        const result=await res.json();
        if(!controller.signal.aborted)set(result);
      }).catch(()=>{if(!controller.signal.aborted)fail(true);}).finally(()=>{if(!controller.signal.aborted)wait(false);});
    return ()=>controller.abort();
  },[organization,expectedUser,plant,year,retry,selected,update]);

  const all=data?.rows??[];
  const counts={all:all.length,todo:0,partial:0,done:0};
  for(const r of all)counts[stage(r)]++;
  const years=Array.from(new Set([year,...Array.from({length:12},(_,i)=>now+1-i),...(data?.years??[])])).sort((a,b)=>b-a);
  const text=query.trim().toLocaleLowerCase(i18n.language);
  const visible=all.filter(r=>(filter==="all"||filter===stage(r))&&
    (r.name+" "+r.code).toLocaleLowerCase(i18n.language).includes(text));
  if(sort!=="name"){
    const value=(r:ReviewRow)=>sort==="score"?score(r.grades):score(r.grades.slice(+sort*4,+sort*4+4));
    visible.sort((a,b)=>(value(a)??101)-(value(b)??101));
  }
  return <section ref={panel} className="workspace pp-board">
    {supplierBar&&createPortal(<label className="window-period" title={t("annualYear")} onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      <CalendarDays size={17}/>{year}
      <select aria-label={t("annualYear")} value={year} disabled={dirty} onChange={e=>{
        const next=+e.target.value;set(undefined);choose(next);rememberYear?.(next);more(30);
      }}>{years.map(y=><option key={y}>{y}</option>)}</select>
    </label>,supplierBar)}
    {selected?<div className="supplier-detail">
      <button disabled={dirty} onClick={()=>open(undefined)}><ChevronLeft size={16}/>{t("reviews")} · {year}</button>
      <h3>{selected.code} · {selected.name}</h3>
      <SupplierReview plant={plant} code={selected.code} organization={organization} expectedUser={expectedUser}
        writable={writable} busy={busy} campaign={year} onDraft={protect}
        onSaved={()=>set(undefined)}/>
    </div>:<>
      <div className="pp-head">
        <ClipboardCheck size={19}/><strong>{t("reviewTitle")}</strong>

      </div>
      {failed?<button role="alert" onClick={()=>reload(v=>v+1)}>{t("orgUnavailable")} · {t("refreshData")}</button>:
        !data?<Loading/>:<>
        {refreshing&&<Loading compact/>}
        <div className="pp-stages">
          {stages.map(key=><button key={key} aria-pressed={key===filter} onClick={()=>{show(key);more(30);}}>
            {t("review_"+key)}<b>{counts[key]}</b>
          </button>)}
        </div>
        <div className="pp-head">
          <label><Search size={16}/><input aria-label={t("reviewFind")} placeholder={t("reviewFind")} type="search"
            value={query} onChange={e=>{search(e.target.value);more(30);}}/></label>
          <select aria-label={t("reviewSort")} value={sort} onChange={e=>{order(e.target.value);more(30);}}>
            <option value="name">{t("reviewName")}</option>
            <option value="score">{t("reviewScore")} ↑</option>
            {[0,1,2].map(n=><option key={n} value={n}>{t("axis"+n)} ↑</option>)}
          </select>
        </div>
        <small>{t("reviewHint",{year:year-1})}</small>
        {!visible.length&&<p>{t("reviewEmpty")}</p>}
        {visible.slice(0,limit).map(r=>{
          const mark=score(r.grades),last=r.previous?score(r.previous):null;
          const diff=mark!==null&&last!==null?mark-last:null;
          return <button className="pp-candidate" key={r.code} onClick={()=>{remember();open(r);}}>
            <span><strong>{r.name}</strong><small>{r.code} · {completed(r)}/12</small></span>
            <span className="pp-scores">
              {[0,1,2].map(n=>{
                const pct=score(r.grades.slice(n*4,n*4+4));
                return <span key={n} title={t("axis"+n)}>{t("reviewAxis"+n)} <b>{pct===null?"—":pct+" %"}</b></span>;
              })}
            </span>
            <span><b>{mark===null?t("review_"+stage(r)):mark+" %"}</b>
              {diff!==null&&<small>{diff>0?"+":""}{diff} pts</small>}</span>
            <ChevronRight size={16}/>
          </button>;
        })}
        <More shown={limit} total={visible.length} load={()=>more(n=>n+30)}/>
      </>}
    </>}
  </section>;
}
