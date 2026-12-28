import {UniversalTransition} from "echarts/features";
import {useContext,useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {init,use,type ECharts} from "echarts/core";
import {BarChart,LineChart,PieChart,TreemapChart} from "echarts/charts";
import {LegendComponent,DataZoomComponent,GridComponent,MarkLineComponent,TooltipComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import {Display} from "./Personal";
import {palette,type ChartProps} from "./Chart";

use([LegendComponent,UniversalTransition,PieChart,TreemapChart,BarChart,LineChart,TooltipComponent,GridComponent,DataZoomComponent,MarkLineComponent,CanvasRenderer]);
const bands:Record<string,string>={A:"#ec8944",B:"#39b6aa",C:"#8c91e5"};

export default function SpendChart({categories,rows,mode,format,title,visit,integer}:ChartProps){
  const host=useRef<HTMLDivElement>(null);
  const [wide,setWide]=useState<boolean>();
  const instance=useRef<ECharts|null>(null);
  const {light,animations}=useContext(Display);
  const {i18n}=useTranslation();
  const lang=i18n.language;
  const trend=mode==="trend"||mode==="combined"||mode==="timeBars",abc=mode==="pareto",matrix=mode==="matrix";
  // A signed balance has no meaningful angle. Keep every value visible on a signed axis.
  const tree=mode==="tree",single=mode==="single";
  const connected=!!rows[0]?.childGroupId && (mode==="bars"||mode==="split"||tree);
  const pie=single||mode==="split"&&rows.every(r=>r.value>=0)&&rows.some(r=>r.value>0);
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
    if(wide===undefined)return;
    const chart=instance.current!;
    const color=light?"#444950":"#dedee1";
    const lineStyle={color:light?"#e1e2e4":"#49494c"};
    const pct=(n:number)=>n.toLocaleString(lang,{maximumFractionDigits:1})+" %";
    const compact=new Intl.NumberFormat(lang,{notation:"compact",maximumFractionDigits:1});
    const clean=(label:string)=>label.replace(/[{}\r\n]/g," ");
    const zoom=!tree&&!pie&&!matrix&&rows.length>14;
    // Each child series can split from (or collapse back into) the selected parent.
    const data=rows.map((r,i)=>({name:r.label,rank:i,id:connected?r.childGroupId:String(r.index),value:r.value,
      ...(connected?{groupId:r.groupId,childGroupId:r.childGroupId}:{}),
      ...(pie&&i>=6?{label:{show:false},labelLine:{show:false}}:{}),
      itemStyle:{color:r.color??(r.band?bands[r.band]:palette[r.index%palette.length])}}));
    const common={id:"spend",data,universalTransition:connected||tree,emphasis:{focus:"self"}};
    // ECharts inserts a virtual root and sorts treemap nodes. Keep the original row on each node.
    const treeRow=(e:{dataIndex:number;data?:unknown})=>{
      const node=e.data;
      return node&&typeof node==='object'&&'rank' in node&&typeof node.rank==='number'?node.rank:undefined;
    };
    const series=categories?categories.map(c=>({
      id:c.id,name:c.id,color:c.color,data:c.values,type:mode==="trend"?"line":"bar",
      stack:mode==="trend"?undefined:"categories",barMaxWidth:68,
      symbol:"circle",symbolSize:rows.length<36?6:4,showSymbol:true,showAllSymbol:true,
      itemStyle:{color:c.color},lineStyle:{color:c.color,width:2.5},emphasis:{focus:"series"}
    })):tree?[{...common,type:"treemap",roam:false,nodeClick:false,
      left:3,right:3,top:3,bottom:3,visibleMin:0,sort:"desc",breadcrumb:{show:false},
      itemStyle:{borderWidth:2,gapWidth:3,borderColor:light?"#f3f4f6":"#242426",borderRadius:6},
      label:{show:true,position:"insideTopLeft",distance:8,color:"#161b22",fontWeight:650,
        formatter:(e:{dataIndex:number;data?:unknown})=>{
          const r=rows[treeRow(e)??-1];
          return r?clean(r.label).slice(0,32)+"\n"+pct(r.share??0):"";
        }},
      emphasis:{focus:"none",itemStyle:{borderColor:light?"#333":"#fafafa"}}}]:mode==="timeBars"?[{...common,type:"bar",barMaxWidth:76,itemStyle:{borderRadius:[4,4,0,0]}}]:mode==="combined"?[
      {...common,type:"bar",barMaxWidth:48,itemStyle:{borderRadius:[4,4,0,0]}},
      {id:"average",type:"line",data:rows.map(r=>r.average??null),symbol:"circle",symbolSize:6,
        itemStyle:{color:"#3cbcb2"},lineStyle:{width:3},z:4}
    ]:trend?[{...common,type:"line",symbol:"circle",symbolSize:8,showAllSymbol:"auto",
      lineStyle:{width:3,color:"#3cbcb2"},itemStyle:{color:"#3cbcb2"},
      areaStyle:{color:{type:"linear",x:0,y:0,x2:0,y2:1,colorStops:[
        {offset:0,color:"rgba(60,188,178,.34)"},{offset:1,color:"rgba(60,188,178,.02)"}]}}}]:pie?[{...common,type:"pie",radius:single?["69%","80%"]:["48%","79%"],padAngle:single||rows.length>28?0:1.2,
      label:{show:wide&&!single,color,fontSize:12,overflow:"truncate",width:155,
        formatter:({dataIndex,percent}:{dataIndex:number;percent:number})=>
          dataIndex<6?clean(rows[dataIndex].label).slice(0,18)+" · "+pct(percent):""},
      labelLine:{show:wide&&!single,length:10,length2:8},minShowLabelAngle:6,labelLayout:{hideOverlap:true},
      itemStyle:{borderRadius:rows.length>28?0:4},
      emphasis:{scaleSize:7,focus:"self"}}]:
      matrix?data.map((d,i)=>({type:"bar",id:"position"+i,stack:"total",barWidth:20,
        data:[d],label:{show:false},emphasis:{focus:"self"}})):
      [{...common,type:"bar",barMaxWidth:52,itemStyle:{borderRadius:[4,4,0,0]}},
        ...(abc?[{id:"cumulative",type:"line",yAxisIndex:1,data:rows.map(r=>r.cumulative),
          symbolSize:6,itemStyle:{color},lineStyle:{width:2.5},z:4,
          markLine:{silent:true,symbol:"none",label:{show:false},lineStyle:{type:"dashed",color,opacity:.38},
            data:[{yAxis:80},{yAxis:95}]}}]:[])];
    const index=(e:{dataIndex:number;seriesIndex:number;data?:unknown})=>tree?(treeRow(e)??-1):matrix?e.seriesIndex:e.dataIndex;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const draw=()=>chart.setOption({
      animation:animations&&!media.matches,animationDuration:540,animationEasing:"cubicOut",animationDurationUpdate:connected?560:320,animationEasingUpdate:"cubicInOut",
      animationDelay:(i:number)=>Math.min(i,14)*10,
      legend:categories?{type:"scroll",top:2,left:6,right:8,itemWidth:14,itemHeight:10,
        pageIconColor:color,pageTextStyle:{color},textStyle:{color,width:wide?170:105,overflow:"truncate"},
        formatter:(id:string)=>clean(categories.find(c=>c.id===id)?.label??id)}:undefined,
      grid:tree||pie?[]:matrix?{top:0,bottom:0,left:0,right:0}:{top:categories?46:24,left:8,right:abc?12:18,bottom:zoom?54:10,containLabel:true},
      tooltip:{renderMode:"richText",trigger:trend&&!categories?"axis":"item",confine:true,
        formatter:(params:{dataIndex:number;seriesIndex:number;percent?:number}|{dataIndex:number;seriesIndex:number}[])=>{
          const e=Array.isArray(params)?params[0]:params;
          if(!e)return "";
          const r=rows[index(e)];
          if(!r)return "";
          const category=categories?.[e.seriesIndex];
          if(category)return clean(r.label)+"\n"+clean(category.label).slice(0,55)+"\n"+format(category.values[e.dataIndex]);
          const share=r.share??("percent" in e&&typeof e.percent==="number"?e.percent:undefined);
          return clean(r.label).slice(0,44)+"\n"+format(r.value)+(r.note?"\n"+r.note:"")+(share===undefined?"":"   ·   "+pct(share))+
            (r.cumulative===undefined?"":"\n"+r.band+"   ·   Σ "+pct(r.cumulative));
        }},
      xAxis:tree||pie?[]:matrix?{show:false,type:"value",max:"dataMax"}:{type:"category",data:rows.map((r,i)=>abc?String(i+1):clean(r.label)),
        axisTick:{show:false},axisLine:{lineStyle},axisLabel:{color,hideOverlap:true,overflow:"truncate",width:78}},
      yAxis:tree||pie?[]:matrix?{show:false,type:"category",data:[""]}:[
        {type:"value",minInterval:integer?1:0,splitNumber:4,axisLabel:{color,formatter:(n:number)=>compact.format(n)},splitLine:{lineStyle}},
        ...(abc?[{type:"value",min:0,max:100,interval:20,axisLabel:{color,formatter:"{value}%"},splitLine:{show:false}}]:[])],
      dataZoom:zoom?[{type:"slider",xAxisIndex:0,startValue:0,endValue:trend?rows.length-1:13,bottom:8,height:22,brushSelect:false,
        textStyle:{color},borderColor:lineStyle.color,fillerColor:"rgba(53,180,167,.23)",showDataShadow:true}]:[],
      series
    },{replaceMerge:["series","xAxis","yAxis","grid","dataZoom"]});
    chart.dispatchAction({type:"hideTip"});
    draw();
    const click=(event:{componentType:string;dataIndex:number;seriesIndex?:number;data?:unknown})=>{
      const r=rows[tree?(treeRow(event)??-1):matrix?event.seriesIndex??0:event.dataIndex];
      if(event.componentType==="series"&&r)visit(r.index,categories?.[event.seriesIndex??0]);
    };
    chart.on("click",click);
    media.addEventListener("change",draw);
    return ()=>{
      chart.off("click",click);media.removeEventListener("change",draw);
    };
  },[connected,categories,rows,mode,format,visit,lang,light,animations,abc,matrix,pie,tree,single,wide,trend,integer]);
  return <div className={"pp-chart"+(matrix?" pp-matrix":single?" pp-single":tree?" pp-tree":"")}
    role={single?"group":"img"} aria-label={title}>
    <div ref={host}/>{single&&<button className="pp-orbit" onClick={()=>visit(rows[0].index)} title={rows[0].label}>
      <span aria-hidden>{Array.from({length:32},(_,i)=><i key={i} style={{transform:"rotate("+(i*11.25)+"deg) translateY(-42cqh)"}}/>)}</span>
      <strong>100 %</strong><small>{rows[0].label} ›</small>
    </button>}{pie&&!single&&<b aria-hidden>{rows.length}</b>}
  </div>;
}
