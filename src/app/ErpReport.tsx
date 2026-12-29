import {Loading} from "./Loading";
import {ErpGlossary} from "./ErpGlossary";
import {Chart} from "./Chart";
import {More} from "./Progressive";
import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {dimensions} from "../imports/models";
import type {Dimension,breakdown} from "../db/erp-breakdown";
type Props={sites?:boolean;period?:number;inline?:boolean;organization:string;expectedUser:string;update?:object};

export function ErpReport(props:Props){
  const {t}=useTranslation();
  const [open,show]=useState(false);
  if(props.inline)return <section className="erp-report"><Groups {...props}/></section>;
  return <details className="erp-report" onToggle={e=>show(e.currentTarget.open)}>
    <summary>{t("erpAnalysis")}</summary>{open&&<Groups {...props}/>}
  </details>;
}
function Groups({sites,inline,period,organization,expectedUser,update}:Props){
  const {t,i18n}=useTranslation();
  const [field,select]=useState<Dimension>(sites?"site":"docType");
  const [localYear,pick]=useState<number|null>(null);
  const year=inline?period??null:localYear;
  const [query,search]=useState("");
  const [data,set]=useState<Awaited<ReturnType<typeof breakdown>>>();
  const [failed,fail]=useState(false);
  const [retry,reload]=useState(0);
  const [count,more]=useState(60);
  useEffect(()=>{
    const c=new AbortController();
    fail(false);set(undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
      signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)]),
      body:JSON.stringify({action:"erpBreakdown",organization,expectedUser,field,year})})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(d=>{if(!c.signal.aborted)set(d);}).catch(()=>{if(!c.signal.aborted)fail(true);});
    return ()=>c.abort();
  },[organization,expectedUser,field,year,update,retry]);
  const rows=data?.rows.filter(r=>(r.label||t("unclassified")).toLowerCase().includes(query.trim().toLowerCase()))??[];
  const euros=new Map<string,number>();
  if(rows.every(r=>r.eur!==null)){
    for(const r of rows){
      const label=r.label||t("unclassified");
      euros.set(label,(euros.get(label)??0)+Number(r.eur));
    }
  }
  const distribution=[...euros].sort((a,b)=>b[1]-a[1]).map(([label,value],index)=>({index,label,value}));
  const amount=(x:number)=>x.toLocaleString(i18n.language,{minimumFractionDigits:2,maximumFractionDigits:6});
  return <>
    <div className="erp-summary">
      {sites?<strong>{t("plants")} · {period??t("allPeriods")}</strong>:<select aria-label={t("erpAnalysis")} value={field} onChange={e=>{select(e.target.value as Dimension);search("");more(60);}}>
        {dimensions.map(k=><option key={k} value={k}>{t("field_"+k)}</option>)}
      </select>}
      {!inline&&<select aria-label={t("year")} value={year??""} onChange={e=>pick(e.target.value?+e.target.value:null)}>
        <option value="">{t("all")}</option>{(data?.years??(year?[year]:[])).map(y=><option key={y}>{y}</option>)}
      </select>}
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={query} onChange={e=>{search(e.target.value);more(60);}}/>
    </div>
    {!sites&&<details className="pp-erp-guide"><summary>{t("lexTitle")}</summary><ErpGlossary/></details>}
    {failed?<button onClick={()=>reload(v=>v+1)}>{t("orgUnavailable")} · {t("refreshData")}</button>:!data?<Loading/>:<>
      <small>{t("erpSourceTotals")}</small>
      <p><strong>{!rows.length?"—":rows.some(r=>r.eur===null)?t("erpPartial"):
        t("erpControl")+" · "+amount(rows.reduce((n,r)=>n+Number(r.eur),0))+" EUR"}</strong></p>
      {distribution.length>(sites?0:1)&&<Chart mode="bars" rows={distribution} title={t("field_"+field)+" · EUR"}
        format={v=>amount(v)+" EUR"} visit={i=>{search(distribution[i].label);more(60);}}/>}
      <div className="erp-metrics">{rows.slice(0,count).map((r,i)=><div key={i}>
        <strong>{r.label||"—"}</strong><b>{amount(+r.amount)} {r.currency}</b>
        <small>{r.lines} {t("orderLines")} · {t("field_deleted")} {r.deleted}</small>
      </div>)}</div>
      <More shown={count} total={rows.length} load={()=>more(v=>v+60)}/>
    </>}
  </>;
}
