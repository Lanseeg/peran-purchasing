import {useEffect,useRef} from "react";
import {init,use,type ECharts} from "echarts/core";
import {BarChart,PieChart,LineChart,TreemapChart} from "echarts/charts";
import {TooltipComponent,GridComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import {UniversalTransition} from "echarts/features";

use([BarChart,PieChart,LineChart,TreemapChart,TooltipComponent,GridComponent,CanvasRenderer,UniversalTransition]);
export default function DemoPlot({rows,mode,money,open}:{
  rows:[string,number][];mode:"pie"|"bar"|"line"|"treemap";money:(v:number)=>string;open:(name:string)=>void;
}){
  const el=useRef<HTMLDivElement>(null);
  const chart=useRef<ECharts|null>(null);
  useEffect(()=>{
    const host=el.current!;
    const instance=chart.current=init(host);
    const observer=new ResizeObserver(()=>instance.resize());
    observer.observe(host);
    return ()=>{observer.disconnect();instance.dispose();chart.current=null;};
  },[]);
  useEffect(()=>{
    const instance=chart.current!;
    const pie=mode==="pie",tree=mode==="treemap";
    const color=getComputedStyle(el.current!).color;
    const compact=new Intl.NumberFormat(document.documentElement.lang||"fr",{notation:"compact"});
    instance.setOption({
      animation:!matchMedia("(prefers-reduced-motion: reduce)").matches,animationDurationUpdate:460,
      color:["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75","#e37885","#67b2da"],
      tooltip:{renderMode:"richText",confine:true,valueFormatter:money},
      grid:pie||tree?[]:{left:4,right:12,top:15,bottom:8,containLabel:true},
      xAxis:pie||tree?[]:{type:"category",data:rows.map(([name])=>name.split(" · ")[0]),axisLabel:{color,hideOverlap:true}},
      yAxis:pie||tree?[]:{type:"value",axisLabel:{color,formatter:(n:number)=>compact.format(n/100)},splitLine:{lineStyle:{color:"#8883"}}},
      series:[{id:"spend",type:mode,roam:false,nodeClick:false,breadcrumb:{show:false},width:tree?"98%":undefined,height:tree?"96%":undefined,universalTransition:!tree,colorBy:mode==="line"?"series":"data",
        radius:["46%","75%"],barMaxWidth:48,smooth:0.22,
        label:{show:tree||pie&&rows.length<=8,color:tree?"#1a1a1a":color,overflow:"truncate",width:85},
        itemStyle:mode==="line"?{}:{borderRadius:4},
        data:rows.map(([name,value])=>({name,value,id:name}))}]
    },{notMerge:tree||(instance.getOption()?.series as {type?:string}[]|undefined)?.[0]?.type==="treemap",replaceMerge:["series","grid","xAxis","yAxis"]});
    const visit=(e:{name:string})=>open(e.name);
    instance.on("click","series",visit);
    return ()=>{instance.off("click",visit);};
  },[rows,mode,money,open]);
  return <div ref={el} style={{width:"100%",height:"100%"}}/>;
}
