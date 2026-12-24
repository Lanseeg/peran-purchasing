import type {Comparison} from "../db/supplier-comparison";

export type Vendor = Comparison["rows"][number];
export type Mode = "activity"|"relation"|"rating";

export function bubbles(rows:Vendor[], mode:Mode, query:string) {
  const match=query.trim().toLowerCase();
  const filtered=rows.filter(r=>!match || (r.name+" "+r.code).toLowerCase().includes(match));
  // Keep the area scale stable during search and when switching views.
  const max=rows.reduce((n,r)=>Math.max(n,r.amount),0);
  const points=filtered.flatMap(row=>{
    if (row.amount<=0) return [];
    const x=mode==="relation"?row.dependency:row.orders;
    const y=mode==="relation"?row.attraction:mode==="rating"?row.rating:row.amount/row.orders;
    if (x===null || y===null) return [];
    return [{row,x,y,diameter:Math.max(9,48*Math.sqrt(row.amount/max))}];
  });
  return {filtered,points};
}
