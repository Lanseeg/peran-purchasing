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
    {rows.length>12 && <>
      <small>{t("spRanking")} · {rows.length} · {t("spRange")} {page+1}–{page+visible.length}</small>
      <svg className="abc-overview" viewBox="0 0 600 100" role="img" aria-label={t("spRanking")}>
        {[80,95].map(n=><g key={n}><line x1="0" x2="565" y1={100-n} y2={100-n} stroke="currentColor" strokeDasharray="3 4" opacity=".45"/>
          <text x="570" y={Math.max(10,104-n)} fill="currentColor" fontSize="10">{n}%</text></g>)}
        {rows.map((r,i)=><rect key={r.index} data-band={r.band} x={565*i/rows.length} y={100-96*r.value/rows[0].value}
          height={96*r.value/rows[0].value} width={565/rows.length} opacity={i>=page&&i<page+12?1:.55}>
          <title>{r.label} · {format(r.value)} · {percent(r.cumulative)}</title></rect>)}
        <polyline fill="none" stroke="currentColor" strokeWidth="1.8" points={"0,100 "+rows.map((r,i)=>565*(i+1)/rows.length+","+ (100-r.cumulative)).join(" ")}/>
      </svg>
      <input type="range" min={0} max={Math.floor((rows.length-1)/12)} value={page/12}
        aria-label={t("spRange")} onChange={e=>set(+e.target.value*12)}/>
    </>}
    <svg viewBox={`0 0 ${width} 186`} role="img" aria-label="Pareto ABC" style={{maxHeight:220}}>
      {[80,95].map(n=><line key={n} x1={0} x2={width} y1={y(n)} y2={y(n)} stroke="currentColor" opacity=".3" strokeDasharray="4 4"/>)}
      {visible.map((r,i)=>{
        const h=140*r.value/visible[0].value;
        return <g key={r.index} data-band={r.band} onClick={()=>visit(r.index)}>
          <title>{r.label} · {format(r.value)} · {percent(r.cumulative)}</title>
          <rect x={x(i)-18} width={36} height={160} opacity={0}/>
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
