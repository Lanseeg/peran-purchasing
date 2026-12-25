import {useContext,useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {init,use,type ECharts} from "echarts/core";
import {BarChart,LineChart,PieChart} from "echarts/charts";
import {DataZoomComponent,GridComponent,MarkLineComponent,TooltipComponent} from "echarts/components";
import {UniversalTransition} from "echarts/features";
import {CanvasRenderer} from "echarts/renderers";
import {Display} from "./Personal";
import {palette,type ChartProps} from "./Chart";

use([PieChart,BarChart,LineChart,TooltipComponent,GridComponent,DataZoomComponent,MarkLineComponent,UniversalTransition,CanvasRenderer]);
const bands:Record<string,string>={A:"#ec8944",B:"#39b6aa",C:"#8c91e5"};

export default function SpendChart({rows,mode,format,title,visit,integer}:ChartProps){
  const host=useRef<HTMLDivElement>(null);
  const [wide,setWide]=useState(false);
  const instance=useRef<ECharts|null>(null);
  const {light,animations}=useContext(Display);
  const {i18n}=useTranslation();
  const lang=i18n.language;
  const trend=mode==="trend",abc=mode==="pareto",matrix=mode==="matrix";
  // A signed balance has no meaningful angle. Keep every value visible on a signed axis.
  const pie=mode==="split"&&rows.length<=28&&rows.every(r=>r.value>=0)&&rows.some(r=>r.value>0);
  useEffect(()=>{
    const el=host.current!;
    const chart=init(el);
    instance.current=chart;
    let frame=0;
    setWide(el.clientWidth>=550);
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(!el.clientWidth||!el.clientHeight)return;
        setWide(el.clientWidth>=550);
        if(chart.getWidth()!==el.clientWidth||chart.getHeight()!==el.clientHeight)chart.resize();
      });
    });
    observer.observe(el);
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();chart.dispose();instance.current=null;};
  },[]);
  useEffect(()=>{
    const chart=instance.current!;
    const color=light?"#444950":"#dedee1";
    const lineStyle={color:light?"#e1e2e4":"#49494c"};
    const pct=(n:number)=>n.toLocaleString(lang,{maximumFractionDigits:1})+" %";
    const compact=new Intl.NumberFormat(lang,{notation:"compact",maximumFractionDigits:1});
    const clean=(label:string)=>label.replace(/[{}\r\n]/g," ");
    const zoom=!pie&&!matrix&&rows.length>14;
    const data=rows.map((r,i)=>({name:r.label,id:String(r.index),value:r.value,
      ...(pie&&i>=6?{label:{show:false},labelLine:{show:false}}:{}),
      itemStyle:{color:r.color??(r.band?bands[r.band]:palette[r.index%palette.length])}}));
    const common={id:"spend",universalTransition:true,data,emphasis:{focus:"self"}};
    const series=trend?[{...common,type:"line",symbol:"circle",symbolSize:8,showAllSymbol:"auto",
      lineStyle:{width:3,color:"#3cbcb2"},itemStyle:{color:"#3cbcb2"},
      areaStyle:{color:{type:"linear",x:0,y:0,x2:0,y2:1,colorStops:[
        {offset:0,color:"rgba(60,188,178,.34)"},{offset:1,color:"rgba(60,188,178,.02)"}]}}}]:pie?[{...common,type:"pie",radius:["48%","79%"],padAngle:1.2,
      label:{show:wide,color,fontSize:12,overflow:"truncate",width:155,
        formatter:({dataIndex,percent}:{dataIndex:number;percent:number})=>
          dataIndex<6?clean(rows[dataIndex].label).slice(0,18)+" · "+pct(percent):""},
      labelLine:{show:wide,length:10,length2:8},minShowLabelAngle:6,labelLayout:{hideOverlap:true},
      itemStyle:{borderRadius:4},
      emphasis:{scaleSize:7,focus:"self"}}]:
      matrix?data.map((d,i)=>({type:"bar",id:"position"+i,stack:"total",barWidth:20,
        data:[d],label:{show:false},emphasis:{focus:"self"}})):
      [{...common,type:"bar",barMaxWidth:52,itemStyle:{borderRadius:[4,4,0,0]}},
        ...(abc?[{id:"cumulative",type:"line",yAxisIndex:1,data:rows.map(r=>r.cumulative),
          symbolSize:6,itemStyle:{color},lineStyle:{width:2.5},z:4,
          markLine:{silent:true,symbol:"none",label:{show:false},lineStyle:{type:"dashed",color,opacity:.38},
            data:[{yAxis:80},{yAxis:95}]}}]:[])];
    const index=(e:{dataIndex:number;seriesIndex:number})=>matrix?e.seriesIndex:e.dataIndex;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const draw=()=>chart.setOption({
      animation:animations&&!media.matches,animationDuration:420,animationDurationUpdate:470,animationEasingUpdate:"cubicInOut",
      grid:pie?[]:matrix?{top:0,bottom:0,left:0,right:0}:{top:24,left:8,right:abc?12:18,bottom:zoom?54:10,containLabel:true},
      tooltip:{renderMode:"richText",trigger:trend?"axis":"item",confine:true,
        formatter:(params:{dataIndex:number;seriesIndex:number;percent?:number}|{dataIndex:number;seriesIndex:number}[])=>{
          const e=Array.isArray(params)?params[0]:params;
          if(!e)return "";
          const r=rows[index(e)];
          if(!r)return "";
          const share=r.share??("percent" in e&&typeof e.percent==="number"?e.percent:undefined);
          return clean(r.label).slice(0,44)+"\n"+format(r.value)+(r.note?"\n"+r.note:"")+(share===undefined?"":"   ·   "+pct(share))+
            (r.cumulative===undefined?"":"\n"+r.band+"   ·   Σ "+pct(r.cumulative));
        }},
      xAxis:pie?[]:matrix?{show:false,type:"value",max:"dataMax"}:{type:"category",data:rows.map((r,i)=>abc?String(i+1):clean(r.label)),
        axisTick:{show:false},axisLine:{lineStyle},axisLabel:{color,hideOverlap:true,overflow:"truncate",width:78}},
      yAxis:pie?[]:matrix?{show:false,type:"category",data:[""]}:[
        {type:"value",minInterval:integer?1:0,splitNumber:4,axisLabel:{color,formatter:(n:number)=>compact.format(n)},splitLine:{lineStyle}},
        ...(abc?[{type:"value",min:0,max:100,interval:20,axisLabel:{color,formatter:"{value}%"},splitLine:{show:false}}]:[])],
      dataZoom:zoom?[{type:"slider",xAxisIndex:0,startValue:0,endValue:trend?rows.length-1:13,bottom:8,height:22,brushSelect:false,
        textStyle:{color},borderColor:lineStyle.color,fillerColor:"rgba(53,180,167,.23)",showDataShadow:true}]:[],
      series
    },{replaceMerge:["series","xAxis","yAxis","grid","dataZoom"]});
    draw();
    const click=(event:{componentType:string;dataIndex:number;seriesIndex?:number})=>{
      const r=rows[matrix?event.seriesIndex??0:event.dataIndex];
      if(event.componentType==="series"&&r)visit(r.index);
    };
    chart.on("click",click);
    media.addEventListener("change",draw);
    return ()=>{chart.off("click",click);media.removeEventListener("change",draw);};
  },[rows,mode,format,visit,lang,light,animations,abc,matrix,pie,wide,trend,integer]);
  return <div className={"pp-chart"+(matrix?" pp-matrix":"")} role="img" aria-label={title}>
    <div ref={host}/>{pie&&<b aria-hidden>{rows.length}</b>}
  </div>;
}
