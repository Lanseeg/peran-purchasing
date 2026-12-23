import {ErpReport} from "./ErpReport";
import {Kraljic} from "./KraljicMatrix";
import {UploadCloud} from "lucide-react";
import {Pareto} from "./Pareto";
import { createContext, useContext, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Favorite } from "./Personal";
import type { Focus, Report, Slice } from "../db/purchasing";
import { Display } from "./Personal";
import { OrderBook } from "./OrderBook";

type Tools = {
  imports?:()=>void;
  warn:(value:boolean)=>void;update?:object;target?:string;organization:string;expectedUser:string;currency:string;busy:boolean;favorites:Favorite[];
  star:(entry:Focus,add:boolean)=>void; list:(sub:string)=>void;
  jump:(entry:Focus,archived?:boolean)=>void;
};
export const DeskTools = createContext<Tools>(null!);

export function StarButton({kind,code}:Focus) {
  const {favorites,star,busy} = useContext(DeskTools);
  const {t}=useTranslation();
  const saved = favorites.some(f=>f.kind===kind && f.code===code);
  return <button type="button" className="quick-star" aria-pressed={saved} disabled={busy}
    aria-label={t(saved?"removeFavorite":"addFavorite")+" · "+code}
    onClick={()=>star({kind,code},!saved)}><Star size={19} fill={saved?"currentColor":"none"}/></button>;
}

type Step = {label:string;slice:Slice};
const colors = ["#f58540","#3cbcb2","#728fda","#c787bc","#dcb053","#76ac75"];
export function SpendView({focus}:{focus?:Focus}) {
  const {organization,expectedUser,currency,jump,busy,update,warn,imports} = useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const demo = false;
  const [steps,navigate] = useState<Step[]>([]);
  const {chart} = useContext(Display);
  const [percent,toggle] = useState(chart==="percent");
  useEffect(()=>toggle(chart==="percent"),[chart]);
  const [basis,chooseBasis]=useState<NonNullable<Slice["basis"]>>(currency==="EUR"?"erp":"budget");
  useEffect(()=>chooseBasis(currency==="EUR"?"erp":"budget"),[currency,organization]);
  const [unit,chooseUnit]=useState("");
  const [byQty,setQty]=useState(false);
  const [abc,chartABC]=useState(false);
  const [orders,open] = useState(false);
  const [retry,reload] = useState(0);
  const [failed,fail] = useState(false);
  const [report,set] = useState<Report>();
  const slice = steps.at(-1)?.slice ?? {};
  const target = slice.focus ?? focus;
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...slice,basis,focus:target,quantity:abc&&byQty}});
  useEffect(()=>{
    const request = new AbortController();
    const timeout = setTimeout(()=>{fail(true);warn(true);request.abort();},20000);
    set(undefined); fail(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:request.signal})
      .then(async r=>{
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!request.signal.aborted) set(data.book);
      }).catch(()=>{if (!request.signal.aborted) {fail(true);warn(true);}}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);request.abort();};
  },[body,retry,update]);
  const locale = i18n.language==="fr"?"fr-FR":"en-GB";
  const amount = (v:string,c:string)=>abc&&byQty ? Number(v).toLocaleString(locale,{maximumFractionDigits:6})+" "+c : new Intl.NumberFormat(locale,{style:"currency",currency:c,
    minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
  function go(next:Step[]) { set(undefined);navigate(next);reload(n=>n+1); }
  if (!focus && !steps.length && !failed && report && !report.totals.length)
    return <section className="empty-spend">
      <UploadCloud size={30}/><strong role="status">{t("emptySpend")}</strong>
      <small>{t(imports?"emptyOrders":"emptyViewer")}</small>
      {imports && <button className="primary" disabled={busy} onClick={imports}>{t("importOrders")}</button>}
    </section>;
  if (orders) return <OrderBook organization={organization} expectedUser={expectedUser}
    warn={warn} initial={demo} focus={target} close={()=>open(false)}/>;
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const qty=abc&&byQty;
  return <section className="spend-view">
    {!qty&&<div className="spend-basis">
      <label>{t("spBasis")}
        <select value={basis} onChange={e=>{set(undefined);chooseUnit("");chooseBasis(e.target.value as NonNullable<Slice["basis"]>);}}>
          <option value="erp">{t("spERP")}</option>
          <option value="budget">{currency} · {t("spBudget")}</option>
          <option value="native">{t("spRaw")}</option>
        </select>
      </label>
      {selected && <small>{basis==="native"?t("spSplit"):selected.erp?t("spValued"):
        selected.fallback?t("rateGap"):basis==="erp"?t("spIncomplete"):t("rateBasis")}</small>}
    </div>}
    {!focus && !steps.length && !abc && !failed && !!report && <ErpReport organization={organization} expectedUser={expectedUser} update={update}/>}
    {!focus && !steps.length && !abc && <Kraljic organization={organization} expectedUser={expectedUser}
      currency={currency} update={update} busy={busy} jump={jump}/>}
    <button className="abc-toggle" aria-pressed={abc} onClick={()=>{if(abc)go([]);chartABC(!abc);}}>Pareto ABC</button>
    {abc && <div className="source-tabs">
      <button aria-pressed={!byQty} onClick={()=>{set(undefined);setQty(false);reload(n=>n+1);}}>{t("abcSpend")}</button>
      <button aria-pressed={byQty} onClick={()=>{set(undefined);setQty(true);reload(n=>n+1);}}>{t("qtyOrdered")} · {t("field_qty")}</button>
    </div>}
    {abc && !focus && <div className="source-tabs">
      {(["category","supplier","item"] as const).map(rank=><button key={rank}
        aria-pressed={!slice.focus && !slice.category && (slice.rank??"category")===rank}
        onClick={()=>go(rank==="category"?[]:[{label:t(rank),slice:{rank}}])}>
        {t(rank==="category"?"categoryLevel":rank)}</button>)}
    </div>}
    {steps.length>0 && <div className="trail">
      <button onClick={()=>go([])}>{t("portfolio")}</button>
      {steps.map((step,i)=><button key={i} onClick={()=>go(steps.slice(0,i+1))}>› {step.label}</button>)}
    </div>}
    {failed ? <button onClick={()=>reload(n=>n+1)}>{t("orgUnavailable")} · {t("refreshData")}</button> :
    !report ? <div role="status" className="wait-zone">{t("poLoading")}</div> : <>
      {(focus || steps.length>0) && !report.totals.length && <p>{t("noLinkedOrders")}</p>}
      {report.totals.length>1 && <div className="source-tabs">
        {report.totals.map(r=><button key={r.currency} aria-pressed={selected===r} onClick={()=>chooseUnit(r.currency)}>{r.currency}</button>)}
      </div>}
      {report.totals.filter(r=>r===selected).map(total=>{
        const parts = report.rows.filter(r=>r.currency===total.currency);
        const rowLabel=(r:typeof parts[number])=>!r.name?t("unclassified"):
          report.kind==="category"&&r.code.startsWith("ERP · ")?r.name:[r.code,r.name].filter(Boolean).join(" · ");
        const denom = Number(total.amount);
        const ratio = (value:string)=>denom ? Number(value)*100/denom : 0;
        let edge=0;
        const stops = parts.map((r,i)=>{
          const start=edge; edge+=ratio(r.amount);
          return colors[i%colors.length]+" "+start+"% "+edge+"%";
        });
        return <section key={total.currency} className="spend-slice">
          <small>{t(abc&&byQty?"field_qty":"orderedSpend")}</small>
          <button className="sum-button" title={t("flipShare")} onClick={()=>toggle(!percent)}>
            {amount(total.amount,total.currency)}<span>{percent?total.currency:"%"}</span>
          </button>
          <small>{total.orders} {t("orders")} · {total.lines} {t("orderLines")}</small>
          {abc && <Pareto quantity={byQty} key={body} parts={parts.map((r,index)=>({index,value:Number(r.amount),
            label:rowLabel(r)}))}
            format={v=>amount(String(v),total.currency)} visit={i=>{
              const r=parts[i],label=r.name||t("unclassified");
              if(report.kind==="category") go([...steps,{label,slice:{category:r.id}}]);
              else if(report.kind==="sub") go([...steps,{label,slice:{...slice,sub:r.id}}]);
              else if(r.code) go([...steps,{label,slice:{focus:{kind:report.kind as Focus["kind"],code:r.code}}}]);
              else open(true);
            }}/>}
          {!abc && parts.length>1 && denom>0 && parts.every(r=>Number(r.amount)>=0) &&
            <div className="share-wheel" aria-hidden style={{background:"conic-gradient("+stops.join(",")+")"}}>
              <b>{parts.length}</b>
            </div>}
          {!abc && <strong>{t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind)}</strong>}
          {!abc && <div className="share-list">
            {parts.map((r,i)=>{
              const label = rowLabel(r);
              const next = report.kind==="category" ? {category:r.id} :
                report.kind==="sub" ? {...slice,sub:r.id} : {focus:{kind:report.kind as Focus["kind"],code:r.code}};
              return <div key={r.id}>
                <i style={{background:colors[i%colors.length]}}/>
                <button disabled={busy || (r.id==="none" && ["item","supplier"].includes(report.kind))}
                  onClick={()=>go([...steps,{slice:next,label}])}>{label}</button>
                <button title={t("flipShare")} onClick={()=>toggle(!percent)}>
                  {percent ? denom ? ratio(r.amount).toLocaleString(locale,{maximumFractionDigits:2})+" %" : "—" :
                    amount(r.amount,r.currency)}
                </button>
              </div>;
            })}
          </div>}
        </section>;
      })}

      {target && !demo && report.linked.length>0 && <>
        <strong>{t(target.kind==="item"?"sourceVendors":"linkedItems")}</strong>
        <div className="source-links">{report.linked.map(l=><button key={l.code} disabled={busy}
          onClick={()=>jump({kind:target.kind==="item"?"supplier":"item",code:l.code},l.archived)}>
          {l.code} · {l.name}{l.archived && " · "+t("archivedSup")}
          <small>{report.rows.filter(r=>r.code===l.code).map(r=>amount(r.amount,r.currency)).join(" / ") || t("noLinkedOrders")}</small>
        </button>)}</div>
      </>}
    </>}
    {!failed && report && (!steps.length || target) && <button className="primary po-launch" onClick={()=>open(true)}>{t("poBook")}</button>}
  </section>;
}
