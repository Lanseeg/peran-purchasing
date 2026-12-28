import {memo,useCallback,useLayoutEffect,useRef} from "react";
import {Loading} from "./Loading";
import dynamic from "next/dynamic";
import type {Part} from "./abc";

export const palette=["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75","#e37885","#67b2da"];
export type PlotRow=Part & {average?:number;band?:string;cumulative?:number;share?:number;color?:string;note?:string};
export type ChartProps={
  rows:PlotRow[];mode:"timeBars"|"combined"|"tree"|"single"|"split"|"pareto"|"bars"|"matrix"|"trend";title:string;integer?:boolean;
  format:(n:number)=>string;visit:(i:number)=>void;
};

// Also works before the ECharts chunk is ready. Short requests skip the wave.
export function ChartLoading(){return <Loading/>;}

const Plot=dynamic(()=>import("./SpendChart"),{ssr:false,loading:ChartLoading});
// Window focus changes recreate the arrays but must not reset ECharts dataZoom.
const StablePlot=memo(Plot,(a,b)=>a.mode===b.mode && a.title===b.title && a.integer===b.integer &&
  a.visit===b.visit && a.format===b.format && a.rows.length===b.rows.length &&
  a.rows.every((row,i)=>{
    const next=b.rows[i];
    return row.index===next.index && row.label===next.label && row.value===next.value &&
      row.average===next.average && row.band===next.band && row.cumulative===next.cumulative &&
      row.share===next.share && row.color===next.color && row.note===next.note;
  }));
export function Chart(props:ChartProps){
  const latest=useRef(props);
  useLayoutEffect(()=>{latest.current=props;},[props]);
  const visit=useCallback((i:number)=>latest.current.visit(i),[]);
  const format=useCallback((value:number)=>latest.current.format(value),[]);
  // A treemap retains its own display list during exit. Never share that canvas with another series type.
  return <StablePlot key={props.mode} {...props} visit={visit} format={format}/>;
}
