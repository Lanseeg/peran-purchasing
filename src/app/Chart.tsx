import {Loading} from "./Loading";
import dynamic from "next/dynamic";
import type {Part} from "./abc";

export const palette=["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75","#e37885","#67b2da"];
export type PlotRow=Part & {average?:number;band?:string;cumulative?:number;share?:number;color?:string;note?:string};
export type ChartProps={
  rows:PlotRow[];mode:"monthly"|"tree"|"single"|"split"|"pareto"|"bars"|"matrix"|"trend";title:string;integer?:boolean;
  format:(n:number)=>string;visit:(i:number)=>void;
};

// Also works before the ECharts chunk is ready. Short requests skip the wave.
export function ChartLoading(){return <Loading/>;}

const Plot=dynamic(()=>import("./SpendChart"),{ssr:false,loading:ChartLoading});
export function Chart(props:ChartProps){
  // A treemap retains its own display list during exit. Never share that canvas with another series type.
  return <Plot key={props.mode} {...props}/>;
}
