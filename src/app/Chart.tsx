import dynamic from "next/dynamic";
import {useTranslation} from "react-i18next";
import type {Part} from "./abc";

export const palette=["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75","#e37885","#67b2da"];
export type PlotRow=Part & {band?:string;cumulative?:number;share?:number;color?:string;note?:string};
export type ChartProps={
  rows:PlotRow[];mode:"tree"|"single"|"split"|"pareto"|"bars"|"matrix"|"trend";title:string;integer?:boolean;
  format:(n:number)=>string;visit:(i:number)=>void;
};

// Also works before the ECharts chunk is ready. Short requests skip the wave.
export function ChartLoading(){
  const {t}=useTranslation();
  return <div className="pp-wave" role="status">
    <div aria-hidden="true">
      {Array.from({length:25},(_,i)=><span key={i} style={{animationDelay:-i*52+"ms"}}/>)}
    </div>
    <small>{t("poLoading")}</small>
  </div>;
}

const Plot=dynamic(()=>import("./SpendChart"),{ssr:false,loading:ChartLoading});
export function Chart(props:ChartProps){
  // A treemap retains its own display list during exit. Never share that canvas with another series type.
  return <Plot key={props.mode} {...props}/>;
}
