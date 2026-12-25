import {SpendFlow} from "./ItemHistory";
import {AnimatedNumber} from "./Indicators";
import {palette as colors} from "./Chart";
import dynamic from "next/dynamic";
import {SpendDetails} from "./SpendDetails";
import type {Segment} from "../db/segments";
import {ErpReport} from "./ErpReport";
import {Kraljic} from "./KraljicMatrix";
import {UploadCloud} from "lucide-react";
import {Pareto} from "./Pareto";
import { createContext, useContext, useEffect, useState, useRef } from "react";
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
export function SpendView({focus,nodes=[],children}:{focus?:Focus;nodes?:Segment[];children?:React.ReactNode}) {
  const {organization,expectedUser,currency,jump,busy,update,warn,imports,refreshWorkspace} = useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const demo = false;
  const [steps,navigate] = useState<Step[]>([]);
  const [destination,requestPath]=useState<Step[]>();
  const root=useRef<HTMLElement>(null);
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
  const background=tab!=="home";
  const requested=(destination??steps).at(-1)?.slice??{};
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...requested,basis,focus:requested.focus??focus,quantity:abc&&byQty}});
  useEffect(()=>{
    if (background) return;
    const request = new AbortController();
    const timeout = setTimeout(()=>{fail(true);warn(true);request.abort();},20000);
    if(destination===undefined)set(undefined);
    fail(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:request.signal})
      .then(async r=>{
        if (!r.ok) throw Error();
        const data = await r.json();
        if (request.signal.aborted)return;
        if(destination){
          navigate(destination);requestPath(undefined);
          const scroller=root.current?.closest(".content");
          if(scroller&&root.current){
            scroller.scrollTop+=root.current.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10;
          }
        }
        set(data.book);
      }).catch(()=>{if (!request.signal.aborted) {fail(true);warn(true);}}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);request.abort();};
  },[body,retry,update,background]);
  const locale = i18n.language==="fr"?"fr-FR":"en-GB";
  const amount = (v:string,c:string)=>abc&&byQty ? Number(v).toLocaleString(locale,{maximumFractionDigits:6})+" "+c : new Intl.NumberFormat(locale,{style:"currency",currency:c,
    minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
  function go(next:Step[]) {
    const uncoded=next.at(-1)?.slice.category==="none";
    if(uncoded){if(abc&&byQty)set(undefined);chartABC(false);setQty(false);}
    inspect(uncoded);
    // Keep the current canvas until the next report is ready for ECharts.
    requestPath(next);reload(n=>n+1); }
  if (tab==="home" && !focus && !steps.length && !failed && report && !report.totals.length)
    return <section className="empty-spend">
      <UploadCloud size={30}/><strong role="status">{t("emptySpend")}</strong>
      <small>{t(imports?"emptyOrders":"emptyViewer")}</small>
      {imports && <button className="primary" disabled={busy} onClick={imports}>{t("importOrders")}</button>}
    </section>;
  if (orders) return <OrderBook basis={basis} organization={organization} expectedUser={expectedUser}
    warn={warn} initial={demo} focus={target} close={()=>open(false)}/>;
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const qty=abc&&byQty;
  const enough=report?.rows.filter(r=>r.currency===selected?.currency&&Number(r.amount)>0).length??0;
  const showABC=abc&&enough>1;
  const home=!focus&&!steps.length;
  return <section ref={root} className="spend-view" aria-busy={!!destination&&!failed}>
    <div className="source-tabs pp-tabs">
      <button aria-pressed={tab==="home"&&!abc} onClick={()=>{if(qty)set(undefined);view("home");chartABC(false);setQty(false);inspect(false);if(!abc&&steps.length)go([]);}}>{t("spHome")}</button>
      {(abc||(!focus&&home)||enough>1)&&<button className="abc-toggle" aria-pressed={abc} onClick={()=>{
        if(qty)set(undefined);view("home");inspect(false);setQty(false);chartABC(true);
      }}>Pareto ABC</button>}
      {!focus&&<><button aria-pressed={tab==="erp"} onClick={()=>{chartABC(false);setQty(false);view("erp");go([]);}}>{t("erpAnalysis")}</button>
        <button aria-pressed={tab==="kr"} onClick={()=>{chartABC(false);setQty(false);view("kr");go([]);}}>{t("krTitle")}</button>
        <button aria-pressed={tab==="compare"} onClick={()=>{chartABC(false);setQty(false);view("compare");go([]);}}>{t("bcTitle")}</button></>}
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
    <div key={tab} className="pp-stage">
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
    {!focus && !details && <div className="source-tabs">
      {(["category","supplier","item"] as const).map(rank=><button key={rank}
        aria-pressed={!slice.focus && !slice.category && (slice.rank??"category")===rank}
        onClick={()=>go(rank==="category"?[]:[{label:t(rank),slice:{rank}}])}>
        {t(rank==="category"?"categoryLevel":rank)}</button>)}
    </div>}
    {steps.length>0 && <div className="trail">
      <button onClick={()=>go([])}>{t("portfolio")}</button>
      {steps.map((step,i)=><button key={i} aria-current={i===steps.length-1?"page":undefined} onClick={()=>go(steps.slice(0,i+1))}>› {step.label}</button>)}
    </div>}
    {!!destination&&!failed&&<progress className="pp-route" aria-label={t("poLoading")}/>}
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
        function visit(index:number){
          if(busy||destination||!report)return;
          const row=parts[index],label=rowLabel(row);
          if(report.kind==="category")go([...steps,{label,slice:{category:row.id}}]);
          else if(report.kind==="sub")go([...steps,{label,slice:{...slice,sub:row.id}}]);
          else if(row.code&&(report.kind==="item"||report.kind==="supplier"))go([...steps,{label,slice:{focus:{kind:report.kind,code:row.code}}}]);
          else if(!focus){chartABC(false);setQty(false);inspect(true);}
        }
        const plotted=parts.map((r,index)=>({index,value:Number(r.amount),label:rowLabel(r),
          share:denom>0&&Number(r.amount)>=0?ratio(r.amount):undefined}));
        const format=(v:number)=>amount(String(v),total.currency);
        return <section key={total.currency} className="spend-slice" inert={!!destination}>
          {!details&&!abc&&<SpendFlow history={target?.kind==="item"?report.history:[]} currency={total.currency}
            distribution={{rows:plotted,format,visit,level:report.kind,items:report.kind==="item",
              title:t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind),
              single:parts.length===1&&report.kind==="sub"}}/>}
          {!details&&abc&&parts.length>1&&<Pareto quantity={byQty} key={body} split={!showABC}
            parts={plotted} format={format} visit={visit}/>}
          <div className="pp-total">
          <small>{t(abc&&byQty?"field_qty":"orderedSpend")}</small>
          <button className="sum-button" title={t("flipShare")} onClick={()=>toggle(!percent)}>
            <AnimatedNumber value={Number(total.amount)} format={v=>amount(String(v),total.currency)}/><span className="pp-unit">{percent?total.currency:"%"}</span>
          </button>
          <small>{t("historyOrders",{count:total.orders})} · {t("historyLines",{count:total.lines})}</small>
          {!home&&<div className="pp-counts">
            <span>{t("supplier")} <b>{total.vendors}</b></span><span>{t("item")} <b>{total.items}</b></span>
            <span>{t("families")} <b>{total.families}</b></span>
          </div>}
          </div>
          {!focus&&!qty&&<button className="pp-inspect" aria-pressed={details} onClick={()=>{if(details&&slice.category==="none")go([]);else inspect(!details);}}>{t(slice.category==="none"?"spReturn":"spExplore")}</button>}
          {details&&!focus&&!qty&&<SpendDetails key={body+total.currency} organization={organization} expectedUser={expectedUser}
            slice={{...slice,basis,focus:target}} iso={total.currency} currency={currency} nodes={nodes}
            unclassified={slice.category==="none"} jump={code=>jump({kind:"item",code})} refresh={refreshWorkspace??(()=>go(steps))}/>}
          {abc&&!showABC&&<small>{t(enough?"spOnly":"abcNone")}</small>}
          {!details&&!showABC && slice.category!=="none" && <strong>{t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind)}</strong>}
          {!details&&!showABC && slice.category!=="none" && <div className="share-list" key={JSON.stringify(slice)}>
            {parts.map((r,i)=>{
              const label = rowLabel(r);
              return <div key={r.id}>
                <i style={{background:colors[i%colors.length]}}/>
                <button disabled={busy || (r.id==="none" && ["item","supplier"].includes(report.kind))}
                  onClick={()=>visit(i)}>{label}</button>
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
    </div>
  </section>;
}
