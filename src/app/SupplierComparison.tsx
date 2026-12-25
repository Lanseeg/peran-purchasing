import {useReviewChanges} from "./SupplierReview";
import {More} from "./Progressive";
import {useEffect,useMemo,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {ArrowUpRight,ChartScatter} from "lucide-react";
import {init,use} from "echarts/core";
import {ScatterChart} from "echarts/charts";
import {GridComponent,TooltipComponent,DataZoomComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import type {Comparison} from "../db/supplier-comparison";
import type {Focus} from "../db/purchasing";
import {bubbles,type Mode,type Vendor} from "./bubbles";

use([ScatterChart,GridComponent,TooltipComponent,DataZoomComponent,CanvasRenderer]);

type Props={
  organization:string;expectedUser:string;currency:string;erp:boolean;update?:object;
  busy:boolean;jump:(entry:Focus,archived?:boolean)=>void;
};

export default function SupplierComparison(props:Props){
  const {t}=useTranslation();
  const {organization,expectedUser,currency,erp,update}=props;
  const [year,select]=useState<number|null>(null);
  const [mode,view]=useState<Mode>("activity");
  const [result,set]=useState<Comparison>();
  const [retry,reload]=useState(0);
  useReviewChanges(()=>reload(v=>v+1));
  const [loading,wait]=useState(true);
  const body=JSON.stringify({action:"supplierComparison",organization,expectedUser,currency,erp,year});
  useEffect(()=>{
    const controller=new AbortController();
    wait(true);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])})
      .then(async r=>{if(!r.ok) throw Error();return r.json();})
      .then(data=>{if(!controller.signal.aborted)set(data);})
      .catch(()=>{if(!controller.signal.aborted)set(undefined);})
      .finally(()=>{if(!controller.signal.aborted)wait(false);});
    return ()=>controller.abort();
  },[body,update,retry]);
  return <section className="vendor-map">
    <div className="vm-head">
      <strong><ChartScatter size={19}/>{t("bcTitle")}</strong>
      {!!result?.years.length && <select aria-label={t("annualYear")} disabled={loading}
        value={year??result.year??""} onChange={e=>select(Number(e.target.value))}>
        {result.years.map(y=><option key={y}>{y}</option>)}
      </select>}
    </div>
    {loading?<div className="wait-zone" role="status">{t("poLoading")}</div>:
      !result?<button onClick={()=>{select(null);reload(n=>n+1);}}>{t("orgUnavailable")} · {t("refreshData")}</button>:
      result.gap?<p role="status">{t(erp?"krSourceGap":"krFX")}</p>:
      !result.rows.length?<p role="status">{t("bcEmpty")}</p>:<>
        <div className="source-tabs">
          {(["activity","relation","rating"] as const).map(m=>
            <button key={m} aria-pressed={mode===m} onClick={()=>view(m)}>{t(m==="activity"?"bcActivity":m)}</button>)}
        </div>
        <Explorer key={body} {...props} rows={result.rows} mode={mode}/>
      </>}
  </section>;
}

function Explorer({rows,mode,currency,busy,jump}:Props & {rows:Vendor[];mode:Mode}){
  const {t,i18n}=useTranslation();
  const [query,search]=useState("");
  const [limit,more]=useState(10);
  const [code,choose]=useState<string>();
  const {filtered,points}=useMemo(()=>bubbles(rows,mode,query),[rows,mode,query]);
  const nonPositive=filtered.filter(r=>r.amount<=0).length;
  const selected=filtered.find(r=>r.code===code)??points[0]?.row??filtered[0];
  const money=new Intl.NumberFormat(i18n.language,{style:"currency",currency,maximumFractionDigits:2});
  const metric=(n:number|null,suffix:string)=>n===null?"—":n.toLocaleString(i18n.language)+suffix;
  const x=t(mode==="relation"?"theirShare":"orders");
  const y=t(mode==="activity"?"bcAverage":mode==="rating"?"rating":"attraction");
  const axes="↑ "+y+" ("+(mode==="activity"?currency:mode==="rating"?"%":"0–10")+")   ·   → "+x+(mode==="relation"?" (%)":"");
  return <>
    <input type="search" aria-label={t("bcSearch")} placeholder={t("bcSearch")} value={query}
      onChange={e=>{search(e.target.value);more(10);choose(undefined);}}/>
    <div className="vm-count"><b>{points.length} / {filtered.length} {t("bcPlotted")}</b>
      <small>{t("bcSize")}</small></div>
    {points.length>0 && <>
      <small>{axes}</small>
      <Plot points={points} mode={mode} currency={currency} choose={choose} selected={selected.code} axes={axes}/>
    </>}
    {nonPositive>0 && <small>{t("bcOmitted")} ({nonPositive})</small>}
    {filtered.length>points.length+nonPositive && <small role="status">{t(mode==="relation"?"bcMissing":"bcPartial")}</small>}
    {mode==="relation"&&<small>{t("relationHint")}</small>}
    {!selected?<p role="status">{t("noMatchSup")}</p>:<>
      <div className="vm-detail" aria-live="polite">
        <button disabled={busy} onClick={()=>jump({kind:"supplier",code:selected.code},selected.archived)}>
          {selected.name} · {selected.code} {selected.archived&&t("archivedSup")} <ArrowUpRight size={17}/>
        </button>
        <dl>{[
          [t("annualSpend"),money.format(selected.amount)],
          [t("orders"),selected.orders.toLocaleString(i18n.language)],
          [t("bcAverage"),money.format(selected.amount/selected.orders)],
          [t("theirShare"),metric(selected.dependency," %")],
          [t("attraction"),metric(selected.attraction," / 10")],
          [t("rating"),metric(selected.rating," %")]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {(selected.dependency??0)>100&&<small>{t("checkSales")}</small>}
      </div>
      <small>{t("bcHelp")}</small>
      <div className="vm-list">
        {filtered.slice(0,limit).map(r=><button key={r.code} aria-pressed={r.code===selected.code} onClick={()=>choose(r.code)}>
          <span>{r.name} <small>· {r.code}</small></span><b>{money.format(r.amount)}</b>
        </button>)}
      </div>
      <More shown={limit} total={filtered.length} load={()=>more(n=>n+20)}/>
    </>}
  </>;
}

type Points=ReturnType<typeof bubbles>["points"];
function Plot({points,mode,currency,choose,selected,axes}:{
  points:Points;mode:Mode;currency:string;choose:(code:string)=>void;selected:string;axes:string
}){
  const ref=useRef<HTMLDivElement>(null);
  const chart=useRef<ReturnType<typeof init>|null>(null);
  const {i18n}=useTranslation();
  const lang=i18n.language;
  useEffect(()=>{
    const el=ref.current!;
    const instance=init(el);
    chart.current=instance;
    const compact=new Intl.NumberFormat(lang,{notation:"compact",maximumFractionDigits:1});
    const money=new Intl.NumberFormat(lang,{style:"currency",currency,maximumFractionDigits:2});
    const fmt=(n:number)=>compact.format(n);
    const shell=el.closest(".shell");
    const draw=()=>{
      const style=getComputedStyle(el);
      const color=style.getPropertyValue("--muted").trim();
      const lineStyle={color:style.getPropertyValue("--border").trim()};
      const axis={type:"value",axisLabel:{color,formatter:fmt,hideOverlap:true},splitLine:{lineStyle},axisLine:{lineStyle}};
      instance.setOption({
        animation:shell?.getAttribute("data-motion")!=="false"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches,animationDuration:300,animationDurationUpdate:160,
        grid:{left:8,right:28,top:28,bottom:56,containLabel:true},
        tooltip:{trigger:"item",renderMode:"richText",confine:true,
          formatter:({dataIndex}:{dataIndex:number})=>{
            const {row,x,y}=points[dataIndex];
            const title=row.name.replace(/[{}\r\n]/g," ").slice(0,32);
            const horizontal=x.toLocaleString(lang)+(mode==="relation"?" %":"");
            const vertical=mode==="activity"?money.format(y):y+(mode==="rating"?" %":" / 10");
            return title+"\n"+money.format(row.amount)+"\n↑ "+vertical+"   → "+horizontal;
          }},
        xAxis:{...axis,minInterval:mode==="relation"?undefined:1},
        yAxis:{...axis,max:mode==="rating"?100:mode==="relation"?10:undefined},
        dataZoom:[{type:"slider",xAxisIndex:0,bottom:7,height:18,filterMode:"filter",brushSelect:false,
          borderColor:lineStyle.color,textStyle:{color},fillerColor:"rgba(53,180,167,.23)",showDataShadow:false}],
        series:[{type:"scatter",clip:false,selectedMode:"single",progressive:0,
          itemStyle:{color:"#22a99e",borderWidth:1,borderColor:"#137c76",opacity:.67},
          select:{itemStyle:{color:"#fa903c",borderColor:"#faba87",borderWidth:2,opacity:1}},
          emphasis:{focus:"self",scale:1.13},
          data:points.map(p=>({id:p.row.code,value:[p.x,p.y],symbolSize:p.diameter}))}]
      });
    };
    draw();
    instance.on("click",event=>{if(event.componentType==="series"){
      instance.dispatchAction({type:"select",seriesIndex:0,dataIndex:event.dataIndex});
      choose(points[event.dataIndex].row.code);
    }});
    let frame=0;
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>instance.resize());
    });
    observer.observe(el);
    const theme=new MutationObserver(draw);
    if(shell)theme.observe(shell,{attributes:true,attributeFilter:["class","data-motion"]});
    return ()=>{theme.disconnect();observer.disconnect();cancelAnimationFrame(frame);instance.dispose();chart.current=null;};
  },[points,mode,currency,choose,lang]);
  useEffect(()=>{
    const index=points.findIndex(p=>p.row.code===selected);
    if(index>=0) chart.current?.dispatchAction({type:"select",seriesIndex:0,dataIndex:index});
    else chart.current?.dispatchAction({type:"unselect",seriesIndex:0,dataIndex:points.map((_,i)=>i)});
  },[selected,points,mode,currency,lang]);
  return <div ref={ref} className="vm-plot" role="img" aria-label={axes}/>;
}
