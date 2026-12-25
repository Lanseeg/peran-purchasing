import {useEffect,useMemo,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChartColumn,ChartPie,LayoutPanelLeft} from "lucide-react";
import {Chart,type ChartProps} from "./Chart";
import {periods,type Period,type HistoryRow} from "./order-history";

type Distribution=Pick<ChartProps,"rows"|"format"|"visit"> & {level:string;title:string;items:boolean;single:boolean};
export function SpendFlow({history,currency,distribution:d}:{history:HistoryRow[];currency:string;distribution:Distribution}){
  type Plot="split"|"tree"|"bars";
  const [views,setViews]=useState<Record<string,Plot>>({});
  const [showSuppliers,toggleSuppliers]=useState(false);
  const {t,i18n}=useTranslation();
  const [period,group]=useState<Period>("month");
  const [counts,toggle]=useState(false);
  const [index,select]=useState<number>();
  useEffect(()=>{
    if(!history.length){toggleSuppliers(false);select(undefined);}
  },[history.length]);
  const lang=i18n.language;
  const {rows,format}=useMemo(()=>{
    const money=new Intl.NumberFormat(lang,{style:"currency",currency});
    const date=new Intl.DateTimeFormat(lang,{year:"numeric",month:"short",timeZone:"UTC"});
    const ordersLabel=(n:number)=>t("historyOrders",{count:n});
    const format=(value:number)=>counts?ordersLabel(value):money.format(value);
    const rows=periods(history,currency,period).map(({year,month,amount,orders,lines},index)=>{
      const label=period==="year"?String(year):period==="quarter"?
        t("historyQ")+Math.ceil(month/3)+" "+year:date.format(new Date(Date.UTC(year,month-1,1)));
      return {index,label,value:counts?orders:amount,color:"#3cbcb2",
        note:(counts?money.format(amount):ordersLabel(orders))+" · "+t("historyLines",{count:lines})};
    });
    return {rows,format};
  },[history,currency,lang,t,period,counts]);
  const trend=rows.length>0&&(d.rows.length<2||!showSuppliers);
  const positive=d.rows.every(r=>r.value>0);
  const preferred=views[d.level];
  const crowded=d.rows.length>28;
  const mode=!positive?"bars":d.single?"single":preferred==="tree"?"tree":
    crowded?"bars":preferred??(d.items?"bars":"split");
  const plots=[["split",ChartPie],["tree",LayoutPanelLeft],["bars",ChartColumn]] as const;
  if(!trend&&!d.rows.length)return null;
  const current=rows[index??rows.length-1]??rows[rows.length-1];
  return <section className={trend?"pp-history":"pp-flow"}>
    {rows.length>0&&d.rows.length>1&&<div className="source-tabs">
      <button aria-pressed={trend} onClick={()=>toggleSuppliers(false)}>{t("historyShort")}</button>
      <button aria-pressed={!trend} onClick={()=>toggleSuppliers(true)}>{t("supplier")}</button>
    </div>}
    {trend?<>
    <div><strong>{t("historyTitle")}</strong>
      <select aria-label={t("historyPeriod")} value={period} onChange={e=>{group(e.target.value as Period);select(undefined);}}>
        {(["month","quarter","year"] as const).map(key=><option key={key} value={key}>{t("history_"+key)}</option>)}
      </select>
    </div>
    <div className="source-tabs">
      <button aria-pressed={!counts} onClick={()=>toggle(false)}>{t("abcSpend")} · {currency}</button>
      <button aria-pressed={counts} onClick={()=>toggle(true)}>{t("historyCount")}</button>
    </div>
    </>:<div className="pp-views">
      <strong>{d.title}</strong>
      {mode!=="single"&&plots.map(([key,Icon])=>
        <button key={key} title={t("plot_"+key)} aria-label={t("plot_"+key)}
          disabled={key!=="bars"&&(!positive||(key==="split"&&crowded))}
          aria-pressed={key===mode} onClick={()=>setViews({...views,[d.level]:key})}>
          <Icon size={16}/>{key==="tree"&&<span>{t("plot_tree")}</span>}
        </button>)}
    </div>}
    <Chart title={trend?t("historyTitle")+" · "+t(counts?"historyCount":"abcSpend"):d.title}
      mode={trend?"trend":mode} integer={trend&&counts} rows={trend?rows:d.rows}
      format={trend?format:d.format} visit={trend?select:d.visit}/>
    {trend&&<>
    <div>
      <select aria-label={t("historyInspect")} value={current.index} onChange={e=>select(+e.target.value)}>
        {rows.map(r=><option key={r.index} value={r.index}>{r.label}</option>)}
      </select>
      <output><b>{format(current.value)}</b> · {current.note}</output>
    </div>
    <small>{t("historyNote")}</small></>}
    {!trend&&!positive&&<small>{t("plotSigned")}</small>}
  </section>;
}
