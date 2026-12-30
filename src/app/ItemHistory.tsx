import {distribution,type PlotMode} from "./distribution";
import {useMemo,useState} from "react";
import {useTranslation} from "react-i18next";
import {MapPinned,ChartColumn,ChartPie,LayoutPanelLeft} from "lucide-react";
import {Chart,type ChartProps} from "./Chart";
import {rollingSpend,periods,type Period,type HistoryRow} from "./order-history";

export type {PlotMode} from "./distribution";
type Distribution=Pick<ChartProps,"rows"|"format"|"visit"> & {preferred?:PlotMode;choose:(mode:PlotMode)=>void;title:string;items:boolean;single:boolean};
export type PlotFrame=(chart:React.ReactNode,plots?:React.ReactNode,mode?:PlotMode|"map")=>React.ReactNode;
export function SpendFlow({siteMap,categories,splitLabel,timeStyle,timeline,historyTitle,history,currency,distribution:d,summary,frame,transition}:{
  siteMap?:{active:boolean;show:(active:boolean)=>void;content:React.ReactNode};
  categories?:ChartProps["categories"];splitLabel?:string;timeStyle?:"combined"|"bars"|"line";timeline?:"monthly"|"annual"|null;historyTitle?:string;transition:(commit:()=>void)=>void;frame?:PlotFrame;history:HistoryRow[];currency:string;distribution:Distribution;summary:(plots?:React.ReactNode)=>React.ReactNode
}){
  const [showSuppliers,toggleSuppliers]=useState(false);
  const {t,i18n}=useTranslation();
  const [period,group]=useState<Period>(timeline==="annual"?"year":"month");
  const [counts,toggle]=useState(false);
  const [selectedCategory,selectCategory]=useState<string>();
  const [index,select]=useState<number>();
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
  const trend=timeline===undefined&&rows.length>0&&(d.rows.length<2||!showSuppliers);
  const {mode,points,excluded,available}=distribution(d.rows,d.preferred,d.items,d.single);
  const selectedMode=siteMap?.active?"map":mode==="single"?"split":mode;
  const modes=[["split",ChartPie],["tree",LayoutPanelLeft],["bars",ChartColumn]] as const;
  if(!trend&&!d.rows.length)return <>{frame?.(null)}{summary()}</>;
  const current=rows[index??rows.length-1]??rows[rows.length-1];
  const timeView=timeline&&rows.length>0?timeline:undefined;
  const picked=categories?.find(c=>c.id===selectedCategory);
  const timeTitle=t(timeView==="annual"?"annualSpend":"monthlySpend");
  const plots=!trend&&<div className="pp-views">
    {modes.map(([key,Icon])=>
      <button key={key} title={t("plot_"+key)} aria-label={t("plot_"+key)}
        disabled={key!=="bars"&&!available}
        aria-pressed={!timeView&&key===selectedMode} onClick={()=>{if(timeView||key!==selectedMode){if(siteMap?.active)siteMap.show(false);d.choose(key);}}}>
        <Icon size={16}/>{(frame||key==="tree")&&<span>{t("plot_"+key)}</span>}
      </button>)}
    {siteMap&&<button type="button" title={t("plantMap")} aria-label={t("plantMap")}
      aria-pressed={siteMap.active} onClick={()=>siteMap.show(true)}>
      <MapPinned size={16}/><span>{t("plantMap")}</span>
    </button>}
  </div>;
  const months=timeView==="monthly"&&timeStyle==="combined"?periods(history,currency,"month"):[];
  const chart=siteMap?.active?siteMap.content:timeView?<Chart categories={categories} mode={timeStyle==="line"?"trend":timeStyle==="combined"?"combined":"timeBars"} title={timeTitle} format={d.format} visit={(i,c)=>{select(i);selectCategory(c?.id);}}
    rows={rows.map((r,i)=>{
      const average=months.length?rollingSpend(months,i):undefined;
      return {...r,average,color:timeStyle==="line"?"#3cbcb2":"#f58540",note:r.note+(average===undefined?"":"\n"+t("movingSpend")+" "+d.format(average))};
    })}/>:<Chart key={trend?period+String(counts):"distribution"} title={trend?(historyTitle??t("historyTitle"))+" · "+t(counts?"historyCount":"abcSpend"):d.title}
      mode={trend?"trend":mode} integer={trend&&counts} rows={trend?rows:points}
      format={trend?format:d.format} visit={trend?select:d.visit}/>;
  return <section className="pp-flow">
    {frame?frame(chart,plots,timeView||trend?undefined:selectedMode):chart}
    {timeView&&<div className="monthly-key">
      {categories?<strong>{timeTitle} · {splitLabel??t("timeByCategory")}</strong>:<span className={timeStyle==="line"?"curve":undefined}>{timeTitle}</span>}{months.length>=3&&<span>{t("movingSpend")}</span>}
      {index!==undefined&&rows[index]&&<output>{rows[index].label} · {picked&&picked.label+" · "}{format(picked?.values[index]??rows[index].value)}</output>}
    </div>}
    {summary(frame?undefined:plots)}
    {timeline===undefined&&rows.length>0&&d.rows.length>1&&<div className="source-tabs">
      <button aria-pressed={trend} onClick={()=>transition(()=>toggleSuppliers(false))}>{t("historyShort")}</button>
      <button aria-pressed={!trend} onClick={()=>toggleSuppliers(true)}>{t("supplier")}</button>
    </div>}
    {trend&&<section className="pp-history">
    <div><strong>{(historyTitle??t("historyTitle"))}</strong>
      <select aria-label={t("historyPeriod")} value={period} onChange={e=>{group(e.target.value as Period);select(undefined);}}>
        {(["month","quarter","year"] as const).map(key=><option key={key} value={key}>{t("history_"+key)}</option>)}
      </select>
    </div>
    <div className="source-tabs">
      <button aria-pressed={!counts} onClick={()=>toggle(false)}>{t("abcSpend")} · {currency}</button>
      <button aria-pressed={counts} onClick={()=>toggle(true)}>{t("historyCount")}</button>
    </div>
    <div>
      <select aria-label={t("historyInspect")} value={current.index} onChange={e=>select(+e.target.value)}>
        {rows.map(r=><option key={r.index} value={r.index}>{r.label}</option>)}
      </select>
      <output><b>{format(current.value)}</b> · {current.note}</output>
    </div>
    <small>{t("historyNote")}</small></section>}
    {!siteMap?.active&&!trend&&!timeView&&excluded>0&&<small>{mode==="bars"?t("plotSigned"):t("positiveShare",{count:excluded})}</small>}
  </section>;
}
