import {useState} from "react";
import {useTranslation} from "react-i18next";
import {classify,type Part} from "./abc";

export function Pareto({parts,format,visit,quantity}:{quantity?:boolean;parts:Part[];format:(v:number)=>string;visit:(i:number)=>void}){
  const {t,i18n}=useTranslation();
  const [offset,set]=useState(0);
  const rows=classify(parts);
  if(!rows.length)return <p>{t("abcNone")}</p>;
  const page=Math.min(offset,Math.floor((rows.length-1)/12)*12);
  const visible=rows.slice(page,page+12);
  const percent=(n:number)=>n.toLocaleString(i18n.language,{maximumFractionDigits:1})+" %";
  const x=(i:number)=>30+i*42;
  const y=(n:number)=>159-1.42*n;
  const width=x(visible.length);
  return <section className="abc">
    <strong>Pareto ABC · {t(quantity?"field_qty":"abcSpend")}</strong>
    <div className="abc-legend">{["A","B","C"].map(b=>{
      const group=rows.filter(r=>r.band===b);
      return <span key={b} data-band={b}>{b} · {group.length} · {percent(group.reduce((s,r)=>s+r.share,0))}</span>;
    })}</div>
    <small>{t("abcNote")}</small>
    <svg viewBox={`0 0 ${width} 186`} role="img" aria-label="Pareto ABC" style={{maxHeight:220}}>
      {[80,95].map(n=><line key={n} x1={0} x2={width} y1={y(n)} y2={y(n)} stroke="currentColor" opacity=".3" strokeDasharray="4 4"/>)}
      {visible.map((r,i)=>{
        const h=140*r.value/rows[0].value;
        return <g key={r.index} data-band={r.band} onClick={()=>visit(r.index)}>
          <title>{r.label} · {format(r.value)} · {percent(r.cumulative)}</title>
          <rect x={x(i)-13} y={159-h} width={26} height={h} rx={3}/>
          <text x={x(i)} y={176} textAnchor="middle" fill="currentColor" fontSize="11">{page+i+1}</text>
        </g>;
      })}
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={visible.map((r,i)=>x(i)+","+y(r.cumulative)).join(" ")}/>
      {visible.map((r,i)=><circle key={i} cx={x(i)} cy={y(r.cumulative)} r="3" fill="currentColor"/>)}
    </svg>
    {visible.map((r,i)=><button key={r.index} className="abc-row" onClick={()=>visit(r.index)}>
      <b data-band={r.band}>{page+i+1} {r.band}</b><span>{r.label}</span>
      <span>{format(r.value)}<small>{percent(r.share)} · Σ {percent(r.cumulative)}</small></span>
    </button>)}
    {rows.length>12&&<div className="rev-actions">
      <button disabled={!page} onClick={()=>set(page-12)}>←</button> {page+1}–{page+visible.length} / {rows.length}
      <button disabled={page+12>=rows.length} onClick={()=>set(page+12)}>→</button>
    </div>}
  </section>;
}
