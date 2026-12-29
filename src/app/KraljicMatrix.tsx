import {Loading} from "./Loading";
import {Chart} from "./Chart";
import {More} from "./Progressive";
import {useEffect,useMemo,useState} from "react";
import {useTranslation} from "react-i18next";
import {Grid2X2,ChevronRight} from "lucide-react";
import type {Data} from "./spend";
import type {Focus} from "../db/purchasing";
import type {MatrixResult} from "../db/kraljic";
import {aggregate,place,type Level,type Position,type Scenario,type Portfolio} from "./kraljic";

type Props={plant?:string;period?:number;inline?:boolean;erp?:boolean;demo?:Data;currency:string;organization?:string;expectedUser?:string;update?:object;
  busy?:boolean;jump:(entry:Focus,archived?:boolean)=>void};
type Category={id:string;name:string};
const positions:Position[]=["leverage","strategic","routine","bottleneck"];

export function Kraljic(props:Props){
  const {t}=useTranslation();
  const [open,toggle]=useState(false);
  if(props.inline)return <section className="kraljic"><Explorer {...props}/></section>;
  return <section className="kraljic">
    <button className="kr-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      <Grid2X2 size={17}/>{t("krTitle")}<ChevronRight size={16}/>
    </button>
    {open && <Explorer {...props}/>}
  </section>;
}
function Explorer(props:Props){
  const {t}=useTranslation();
  const {organization,expectedUser,currency,demo,update}=props;
  const [localYear,select]=useState<number|null>(null);
  const year=props.inline?props.period??null:localYear;
  const [level,setLevel]=useState<Level>("item");
  const [category,drill]=useState<Category>();
  const [loading,setLoading]=useState(!demo);
  const [result,set]=useState<MatrixResult>();
  const [retry,reload]=useState(0);
  const body=JSON.stringify({action:"kraljic",plant:props.plant,erp:props.erp,organization,expectedUser,level,year,category:category?.id??null,currency});
  const local=useMemo(()=>demo && aggregate(demo.map(r=>({
    item:r.item,name:r.item,supplier:r.supplier,vendor:r.supplier,category:r.category,label:r.category,
    archived:false,amount:r.cents/100
  })),level,category?.id),[demo,level,category]);
  useEffect(()=>{
    if(demo)return;
    const controller=new AbortController();
    setLoading(true);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])})
      .then(async r=>{if(!r.ok) throw Error();return r.json();})
      .then(data=>{if(!controller.signal.aborted)set(data);})
      .catch(()=>{if(!controller.signal.aborted)set(undefined);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[body,update,demo,retry]);
  const portfolio=local??result?.portfolio;
  return <div className="kr-content">
    <div className="kr-actions">
      {(["item","category"] as const).map(k=><button key={k} aria-pressed={level===k && !category}
        onClick={()=>{drill(undefined);setLevel(k);}}>{t(k==="item"?"item":"categoryLevel")}</button>)}
      {!demo && !props.inline && <select aria-label={t("year")} value={year??""} onChange={e=>select(e.target.value?+e.target.value:null)}>
        <option value="">{t("all")}</option>
        {result?.years.map(y=><option key={y}>{y}</option>)}
      </select>}
    </div>
    {category && <button className="kr-link" onClick={()=>{setLevel("category");drill(undefined);}}>‹ {category.name}</button>}
    {loading?<Loading/>:
      !portfolio?<button onClick={()=>reload(v=>v+1)}>{t("orgUnavailable")} · {t("refreshData")}</button>:
      result?.gap?<p role="status">{t(props.erp?"krSourceGap":"krFX")}</p>:
      <Grid key={body} {...props} portfolio={portfolio} level={level} inspect={entry=>{drill(entry);setLevel("item");}}/>}
  </div>;
}
function Grid({portfolio,level,currency,jump,busy,inspect}:Props & {portfolio:Portfolio;level:Level;inspect:(entry:Category)=>void}){
  const {t,i18n}=useTranslation();
  const [impact,cut]=useState(80),[risk,limit]=useState(75);
  const [changes,change]=useState(new Map<string,Scenario>());
  const [selected,choose]=useState<Position>();
  const [size,more]=useState(12);
  const [query,search]=useState("");
  const money=new Intl.NumberFormat(i18n.language,{style:"currency",currency,maximumFractionDigits:2});
  const pct=(n:number)=>n.toLocaleString(i18n.language,{maximumFractionDigits:1})+" %";
  const rows=useMemo(()=>place(portfolio,impact,risk,changes),[portfolio,impact,risk,changes]);
  function filter(pos?:Position){choose(pos);more(12);search("");}
  const visible=rows.filter(r=>(!selected||selected===r.position) &&
    [r.name,r.id,r.vendor,r.lead].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function adjust(id:string,key:keyof Scenario,value:string){
    const map=new Map(changes);
    const draft={...map.get(id)};
    if(value==="")delete draft[key];else draft[key]=value==="high";
    if(Object.keys(draft).length)map.set(id,draft);else map.delete(id);
    change(map);filter();
  }
  return <>
    {!!portfolio.missing && <small>{t("krMissing")} · {money.format(portfolio.missing)}</small>}
    {!!portfolio.excluded && <small>{t("krExcluded")} · {portfolio.excluded}</small>}
    {!rows.length?<p role="status">{t(level==="category"?"krNoCategory":"krNoItem")}</p>:<>
      <details className="kr-config">
        <summary>{t("krModel")} · {impact} % / {risk} %</summary>
        <p>{t("krExplanation")}</p>
        <label>{t("krImpact")} · {impact} %<input type="range" min="50" max="95" step="5" value={impact}
          onChange={e=>{cut(+e.target.value);filter();}}/></label>
        <label>{t("krRisk")} · {risk} %<input type="range" min="50" max="100" step="5" value={risk}
          onChange={e=>{limit(+e.target.value);filter();}}/></label>
        <button onClick={()=>{change(new Map());cut(80);limit(75);filter();}}>{t("krReset")}</button>
      </details>
      <Chart mode="matrix" title={t("krTitle")} format={v=>money.format(v)} visit={i=>filter(selected===positions[i]?undefined:positions[i])}
        rows={positions.map((pos,index)=>{
          const value=rows.filter(r=>r.position===pos).reduce((sum,r)=>sum+r.amount,0);
          return {index,label:t("kr_"+pos),value,share:100*value/portfolio.total,color:["#45b7aa","#ed9045","#7999db","#d06d92"][index]};
        })}/>
      <small>↑ {t("krImpact")} · {t("krRisk")} →</small>
      <div className="kr-board">
        {positions.map(pos=>{
          const subset=rows.filter(r=>r.position===pos);
          const amount=subset.reduce((sum,r)=>sum+r.amount,0);
          return <button key={pos} className={"kr-cell "+pos} aria-pressed={pos===selected}
            onClick={()=>filter(pos===selected?undefined:pos)}>
            <strong>{t("kr_"+pos)}</strong>
            <b>{money.format(amount)}</b>
            <small>{subset.length} · {pct(100*amount/portfolio.total)}</small>
          </button>;
        })}
      </div>
      {selected && <div className="kr-advice">
        <strong>{t("kr_"+selected)}</strong><p>{t("krPlan_"+selected)}</p>
        <button onClick={()=>filter()}>{t("krAll")}</button>
      </div>}
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={query} onChange={e=>{search(e.target.value);more(12);}}/>
      <small>{visible.length} / {rows.length} · {t("krSimulation")} ({changes.size})</small>
      {visible.slice(0,size).map(r=><div className="kr-row" key={r.id}>
        <button className="kr-link" disabled={busy} onClick={()=>level==="item"?jump({kind:"item",code:r.id}):inspect(r)}>
          {level==="item" && r.name!==r.id?r.id+" · ":""}{r.name} ›
        </button>
        <b>{money.format(r.amount)} · {pct(r.share)}</b>
        <small>{t("kr_"+r.position)}{changes.has(r.id)?" *":""} · {t("krSources")} {r.sources}</small>
        <button className="kr-link" disabled={busy} onClick={()=>jump({kind:"supplier",code:r.lead},r.archived)}>
          {t("krLead")} · {r.vendor} · {pct(r.concentration)} ›
        </button>
        <details><summary>{t("krAdjust")}</summary>
          {(["impact","risk"] as const).map(axis=>{
            const manual=changes.get(r.id)?.[axis];
            return <label key={axis}>{t(axis==="impact"?"krImpact":"krRisk")}
              <select value={manual===undefined?"":manual?"high":"low"} onChange={e=>adjust(r.id,axis,e.target.value)}>
                <option value="">Auto</option><option value="low">{t("krLow")}</option><option value="high">{t("krHigh")}</option>
              </select></label>;
          })}
        </details>
      </div>)}
      <More shown={size} total={visible.length} load={()=>more(size+12)}/>
    </>}
  </>;
}
