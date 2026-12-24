import dynamic from "next/dynamic";
import {SpendDetails} from "./SpendDetails";
import type {Segment} from "../db/segments";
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

const SupplierComparison = dynamic(()=>import("./SupplierComparison"),{loading:()=> <progress/>});

type Tools = {
  refreshWorkspace?:()=>void;imports?:()=>void;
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
export function SpendView({focus,nodes=[],children}:{focus?:Focus;nodes?:Segment[];children?:React.ReactNode}) {
  const {organization,expectedUser,currency,jump,busy,update,warn,imports,refreshWorkspace} = useContext(DeskTools);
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
  const [tab,view]=useState<"home"|"erp"|"kr"|"compare">("home");
  const [details,inspect]=useState(false);
  const [orders,open] = useState(false);
  const [retry,reload] = useState(0);
  const [failed,fail] = useState(false);
  const [report,set] = useState<Report>();
  const slice = steps.at(-1)?.slice ?? {};
  const target = slice.focus ?? focus;
  const comparing=tab==="compare";
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...slice,basis,focus:target,quantity:abc&&byQty}});
  useEffect(()=>{
    if (comparing) return;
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
  },[body,retry,update,comparing]);
  const locale = i18n.language==="fr"?"fr-FR":"en-GB";
  const amount = (v:string,c:string)=>abc&&byQty ? Number(v).toLocaleString(locale,{maximumFractionDigits:6})+" "+c : new Intl.NumberFormat(locale,{style:"currency",currency:c,
    minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
  function go(next:Step[]) {
    const uncoded=next.at(-1)?.slice.category==="none";
    if(uncoded){chartABC(false);setQty(false);}
    inspect(uncoded);
    set(undefined);navigate(next);reload(n=>n+1); }
  if (tab!=="compare" && !focus && !steps.length && !failed && report && !report.totals.length)
    return <section className="empty-spend">
      <UploadCloud size={30}/><strong role="status">{t("emptySpend")}</strong>
      <small>{t(imports?"emptyOrders":"emptyViewer")}</small>
      {imports && <button className="primary" disabled={busy} onClick={imports}>{t("importOrders")}</button>}
    </section>;
  if (orders) return <OrderBook organization={organization} expectedUser={expectedUser}
    warn={warn} initial={demo} focus={target} close={()=>open(false)}/>;
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const qty=abc&&byQty;
  const enough=report?.rows.filter(r=>r.currency===selected?.currency&&Number(r.amount)>0).length??0;
  const showABC=abc&&enough>1;
  const home=!focus&&!steps.length;
  return <section className="spend-view">
    <div className="source-tabs pp-tabs">
      <button aria-pressed={tab==="home"&&!abc} onClick={()=>{view("home");chartABC(false);setQty(false);go([]);}}>{t("spHome")}</button>
      {(abc||(!focus&&home)||enough>1)&&<button className="abc-toggle" aria-pressed={abc} onClick={()=>{
        view("home");inspect(false);if(abc)go([]);else setQty(false);chartABC(!abc);
      }}>Pareto ABC</button>}
      {!focus&&<><button aria-pressed={tab==="erp"} onClick={()=>{chartABC(false);view("erp");go([]);}}>{t("erpAnalysis")}</button>
        <button aria-pressed={tab==="kr"} onClick={()=>{chartABC(false);view("kr");go([]);}}>{t("krTitle")}</button>
        <button aria-pressed={tab==="compare"} onClick={()=>{chartABC(false);view("compare");go([]);}}>{t("bcTitle")}</button></>}
    </div>
    {!qty&&tab!=="erp"&&<div className="spend-basis">
      <label>{t("spBasis")}
        <select value={basis} onChange={e=>{set(undefined);chooseUnit("");chooseBasis(e.target.value as NonNullable<Slice["basis"]>);}}>
          <option value="erp">{t("spERP")}</option>
          <option value="budget">{currency} · {t("spBudget")}</option>
          <option value="native">{t("spRaw")}</option>
        </select>
      </label>
      {selected && tab==="home" && <small>{basis==="native"?t("spSplit"):selected.erp?t("spValued"):
        selected.fallback?t("rateGap"):basis==="erp"?t("spIncomplete"):t("rateBasis")}</small>}
    </div>}
    {tab==="erp"?<ErpReport inline organization={organization} expectedUser={expectedUser} update={update}/>:
     (tab==="compare"||tab==="kr")&&basis==="native"?<p>{t("krNative")}</p>:
     tab==="compare"?<SupplierComparison organization={organization} expectedUser={expectedUser} busy={busy} jump={jump}
       erp={basis==="erp"} currency={basis==="erp"?"EUR":currency} update={update}/>:
     tab==="kr"?<Kraljic inline erp={basis==="erp"} organization={organization}
        expectedUser={expectedUser} currency={basis==="erp"?"EUR":currency} update={update} busy={busy} jump={jump}/>:<>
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
      {(focus || steps.length>0) && !report.totals.length && <p>{t(slice.category==="none"?"spDone":"noLinkedOrders")}</p>}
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
          {!home&&<div className="pp-counts">
            <span>{t("supplier")} <b>{total.vendors}</b></span><span>{t("item")} <b>{total.items}</b></span>
            <span>{t("families")} <b>{total.families}</b></span>
          </div>}
          {!focus&&!qty&&<button className="pp-inspect" aria-pressed={details} onClick={()=>{if(details&&slice.category==="none")go([]);else inspect(!details);}}>{t("spExplore")}</button>}
          {details&&!focus&&!qty&&<SpendDetails key={body+total.currency} organization={organization} expectedUser={expectedUser}
            slice={{...slice,basis,focus:target}} iso={total.currency} currency={currency} nodes={nodes}
            unclassified={slice.category==="none"} jump={code=>jump({kind:"item",code})} refresh={refreshWorkspace??(()=>go(steps))}/>}
          {abc&&!showABC&&<small>{t(enough?"spOnly":"abcNone")}</small>}
          {!details&&showABC && <Pareto quantity={byQty} key={body} parts={parts.map((r,index)=>({index,value:Number(r.amount),
            label:rowLabel(r)}))}
            format={v=>amount(String(v),total.currency)} visit={i=>{
              const r=parts[i],label=r.name||t("unclassified");
              if(report.kind==="category") go([...steps,{label,slice:{category:r.id}}]);
              else if(report.kind==="sub") go([...steps,{label,slice:{...slice,sub:r.id}}]);
              else if(r.code) go([...steps,{label,slice:{focus:{kind:report.kind as Focus["kind"],code:r.code}}}]);
              else {chartABC(false);setQty(false);inspect(true);}
            }}/>}
          {!details&&!showABC && parts.length>1 && denom>0 && parts.every(r=>Number(r.amount)>=0) &&
            <div className="share-wheel" aria-hidden style={{background:"conic-gradient("+stops.join(",")+")"}}>
              <b>{parts.length}</b>
            </div>}
          {!details&&!showABC && slice.category!=="none" && <strong>{t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind)}</strong>}
          {!details&&!showABC && slice.category!=="none" && <div className="share-list">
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
    {home&&!abc&&!details&&children}
    {!failed && report && (!steps.length || target) && <button className="primary po-launch" onClick={()=>open(true)}>{t("poBook")}</button>}
    </>}
  </section>;
}
