import {motion,useReducedMotion} from "framer-motion";
import {Display} from "./Personal";
import {useContext,useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChartNoAxesCombined} from "lucide-react";
import type {Report,Slice} from "../db/purchasing";
import type {Segment} from "../db/segments";
import {DeskTools} from "./DeskTools";
import {SpendDetails} from "./SpendDetails";
import {Loading} from "./Loading";

export function FamilySpend({node,nodes,expanded=false,treeSource}:{treeSource?:string;node?:Segment;nodes:Segment[];expanded?:boolean}){
  const {period,plant,organization,expectedUser,currency,update,analyse,jump,refreshWorkspace}=useContext(DeskTools);
  const {animations}=useContext(Display);
  const reduced=useReducedMotion();
  const {t,i18n}=useTranslation();
  const [result,set]=useState<Report["totals"]>();
  const [error,fail]=useState(false);
  const [retry,reload]=useState(0);
  const [unit,choose]=useState("");
  const slice:Slice={year:period,plant,basis:currency==="EUR"?"erp":"budget",summaryOnly:true,...(treeSource!==undefined?{treeSummary:true,treeSource}:{}),...(node?{[node.level]:node.id}:{})};
  const body=JSON.stringify({action:"purchasing",organization,expectedUser,currency,slice});
  useEffect(()=>{
    const request=new AbortController();
    set(undefined);fail(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,
      signal:AbortSignal.any([request.signal,AbortSignal.timeout(30000)])})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(({book}:{book:Report})=>{if(!request.signal.aborted)set(book.totals);})
      .catch(()=>{if(!request.signal.aborted)fail(true);});
    return ()=>request.abort();
  },[body,update,retry]);
  if(error)return <button onClick={()=>reload(v=>v+1)}>{t("spError")}</button>;
  if(!result)return <span><Loading compact/></span>;
  const selected=result.find(r=>r.currency===unit)??result[0];
  const format=(amount:string,iso:string)=>Number(amount).toLocaleString(i18n.language,{style:"currency",currency:iso});
  return <>
    <span className="family-value">{t("abcSpend")} · {period??t("allPeriods")}
      {!selected && <b>{format("0",currency)}</b>}
      {result.map(r=><b key={r.currency}>{format(r.amount,r.currency)}</b>)}
    </span>
    {selected && treeSource===undefined && !expanded && <button className="segment-edit" title={t("analyseLines")} aria-label={t("analyseLines")} onClick={()=>analyse(node)}>
      <ChartNoAxesCombined size={17}/>
    </button>}
    {selected?.fallback && <small className="family-note">{t("rateGap")}</small>}
    {selected && !selected.fallback && slice.basis==="erp" && !selected.erp && <small className="family-note">{t("spIncomplete")}</small>}
    {selected && expanded && <motion.div className="family-analysis" initial={animations&&!reduced?{opacity:0,y:5}:false} animate={{opacity:1,y:0}} transition={{duration:.18}}>
      {result.length>1 && <div className="family-tabs">{result.map(r=>
        <button key={r.currency} aria-pressed={selected===r} onClick={()=>choose(r.currency)}>{r.currency}</button>)}</div>}
      <SpendDetails vendor={(code,archived)=>jump({kind:"supplier",code},archived)} key={body+selected.currency} organization={organization} expectedUser={expectedUser}
        currency={currency} slice={slice} iso={selected.currency} nodes={nodes} unclassified={false}
        jump={code=>jump({kind:"item",code})} refresh={()=>refreshWorkspace?.()}/>
    </motion.div>}
  </>;
}
