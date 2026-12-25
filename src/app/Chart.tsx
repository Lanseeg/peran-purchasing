import dynamic from "next/dynamic";
import type {Part} from "./abc";

export const palette=["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75","#e37885","#67b2da"];
export type PlotRow=Part & {band?:string;cumulative?:number;share?:number;color?:string;note?:string};
export type ChartProps={
  rows:PlotRow[];mode:"tree"|"single"|"split"|"pareto"|"bars"|"matrix"|"trend";title:string;integer?:boolean;
  format:(n:number)=>string;visit:(i:number)=>void;
};
export const Chart=dynamic(()=>import("./SpendChart"),{ssr:false,loading:()=> <progress/>});
