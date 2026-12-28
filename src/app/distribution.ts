import type {PlotRow} from "./Chart";
export type PlotMode="split"|"tree"|"bars";

export function distribution(rows:PlotRow[],preferred:PlotMode|undefined,items:boolean,single:boolean):{
  mode:PlotMode|"single";points:PlotRow[];excluded:number;available:boolean;
}{
  const positive=rows.filter(r=>r.value>0);
  const excluded=rows.length-positive.length;
  const mode=!positive.length?"bars":preferred??(excluded?"bars":single?"single":items||rows.length>28?"bars":"split");
  if(mode==="bars")return {mode,points:rows,excluded,available:!!positive.length};
  // Keep the original indices for navigation, even after filtering returns.
  const sum=positive.reduce((total,row)=>total+row.value,0);
  const points=positive.map(row=>({...row,share:100*row.value/sum}));
  return {mode,points,excluded,available:true};
}
