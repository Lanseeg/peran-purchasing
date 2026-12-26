import {useState} from "react";
import {useTranslation} from "react-i18next";
import {classify,type Part} from "./abc";
import {Chart} from "./Chart";
import {More} from "./Progressive";

type Props={frame?:(plot:React.ReactNode)=>React.ReactNode;children?:React.ReactNode;quantity?:boolean;parts:Part[];format:(v:number)=>string;visit:(i:number)=>void;split?:boolean};
export function Pareto({parts,format,visit,quantity,split,children,frame}:Props){
  const {t,i18n}=useTranslation();
  const [limit,more]=useState(25);
  const rows=split?[]:classify(parts);
  const percent=(n:number)=>n.toLocaleString(i18n.language,{maximumFractionDigits:1})+" %";
  const title="Pareto ABC · "+t(quantity?"field_qty":"abcSpend");
  if(!split&&!rows.length)return <>{frame?.(null)}{children}<p>{t("abcNone")}</p></>;
  const chart=<Chart rows={split?parts:rows} mode={split?"split":"pareto"} title={split?t("spHome"):title} format={format} visit={visit}/>;
  return <section className="abc">
    {frame?frame(chart):chart}
    {children}
    {!split&&<>
      <strong>{title}</strong>
      <div className="abc-legend">{["A","B","C"].map(b=>{
        const group=rows.filter(r=>r.band===b);
        return <span key={b} data-band={b}>{b} · {group.length} · {percent(group.reduce((s,r)=>s+r.share,0))}</span>;
      })}</div>
      <small>{t("abcNote")}</small>
    </>}
    {!split&&<>
      <small>{t("spRanking")} · {rows.length}</small>
      {rows.slice(0,limit).map((r,i)=><button key={r.index} className="abc-row" onClick={()=>visit(r.index)}>
        <b data-band={r.band}>{i+1} {r.band}</b><span>{r.label}</span>
        <span>{format(r.value)}<small>{percent(r.share)} · Σ {percent(r.cumulative)}</small></span>
      </button>)}
      <More shown={limit} total={rows.length} load={()=>more(n=>n+25)}/>
    </>}
  </section>;
}
