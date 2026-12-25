import {createPortal} from "react-dom";
import {PriceMonitor} from "./CardMetrics";
import {SpendFlow,type PlotMode} from "./ItemHistory";
import {AnimatedNumber} from "./Indicators";
import {ChartLoading,palette as colors} from "./Chart";
import dynamic from "next/dynamic";
import {SpendDetails} from "./SpendDetails";
import type {Segment} from "../db/segments";
import {ErpReport} from "./ErpReport";
import {Kraljic} from "./KraljicMatrix";
import {ArrowUpRight,ChevronRight,Coins,Info,UploadCloud} from "lucide-react";
import {Pareto} from "./Pareto";
import { createContext, useContext, useEffect, useState, useRef, useLayoutEffect } from "react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Favorite } from "./Personal";
import type { Focus, Report, Slice } from "../db/purchasing";
import { Display } from "./Personal";
import { OrderBook } from "./OrderBook";

const SupplierComparison = dynamic(()=>import("./SupplierComparison"),{loading:ChartLoading});

type Tools = {
  comparison?:boolean;
  supplierBar?:HTMLDivElement|null;
  taskbar?:HTMLDivElement|null;
  layer?:HTMLDivElement|null;
  trail?:HTMLDivElement|null;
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
  const {trail}=useContext(DeskTools);
  const [steps,navigate] = useState<Step[]>([]);
  useLayoutEffect(()=>{
    if(!focus&&trail)trail.scrollLeft=trail.scrollWidth;
  },[steps,trail,focus]);
  const [views,setViews]=useState<Record<string,PlotMode>>({});
  const root=useRef<HTMLElement>(null);
  const {chart} = useContext(Display);
  const [percent,toggle] = useState(chart==="percent");
  useEffect(()=>toggle(chart==="percent"),[chart]);
  const [basis,chooseBasis]=useState<NonNullable<Slice["basis"]>>(currency==="EUR"?"erp":"budget");
  useEffect(()=>chooseBasis(currency==="EUR"?"erp":"budget"),[currency,organization]);
  const [explain,setExplain]=useState(false);
  const [unit,chooseUnit]=useState("");
  const [byQty,setQty]=useState(false);
  const [abc,chartABC]=useState(false);
  const [tab,view]=useState<"home"|"erp"|"kr"|"compare"|"ppv">("home");
  const [details,inspect]=useState(false);
  const [orders,open] = useState(false);
  const [retry,reload] = useState(0);
  const [failed,fail] = useState(false);
  const [report,set] = useState<Report>();
  const slice = steps.at(-1)?.slice ?? {};
  const target = slice.focus ?? focus;
  const background=tab!=="home";
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...slice,basis,focus:target,quantity:abc&&byQty}});
  // Controls now sit below the plot. Bring the next plot into view on navigation.
  useLayoutEffect(()=>{
    if(focus)return;
    const scroller=root.current?.closest("article.spend > .content");
    if(scroller)scroller.scrollTop=0;
  },[focus,steps,views,tab,abc,byQty,basis,unit,orders,details]);
  // Abort before the next paint, including when a breadcrumb interrupts a request.
  useLayoutEffect(()=>{
    if (background) return;
    const request = new AbortController();
    const timeout = setTimeout(()=>{fail(true);warn(true);request.abort();},20000);
    set(undefined);
    fail(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:request.signal})
      .then(async r=>{
        if (!r.ok) throw Error();
        const data = await r.json();
        if (request.signal.aborted)return;
        set(data.book);
      }).catch(()=>{if (!request.signal.aborted) {fail(true);warn(true);}}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);request.abort();};
  },[body,retry,update,background]);
  const locale = i18n.language==="fr"?"fr-FR":"en-GB";
  const amount = (v:string,c:string)=>abc&&byQty ? Number(v).toLocaleString(locale,{maximumFractionDigits:6})+" "+c : new Intl.NumberFormat(locale,{style:"currency",currency:c,
    minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
  function go(next:Step[]) {
    const uncoded=next.at(-1)?.slice.category==="none";
    if(uncoded){chartABC(false);setQty(false);}
    inspect(uncoded);
    // Commit the trail immediately so even a slow request can be superseded.
    const scroller=root.current?.closest(".content");
    if(focus&&scroller&&root.current){
      scroller.scrollTop+=root.current.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10;
    }
    set(undefined);fail(false);navigate(next);reload(n=>n+1);
  }
  if (tab==="home" && !focus && !steps.length && !failed && report && !report.totals.length)
    return <section className="empty-spend">
      <UploadCloud size={30}/><strong role="status">{t("emptySpend")}</strong>
      <small>{t(imports?"emptyOrders":"emptyViewer")}</small>
      {imports && <button className="primary" disabled={busy} onClick={imports}>{t("importOrders")}</button>}
    </section>;
  if (orders) return <OrderBook basis={basis} organization={organization} expectedUser={expectedUser}
    warn={warn} initial={demo} focus={target} close={()=>open(false)}/>;
  const crumbs=<div className="trail" onKeyDown={e=>e.stopPropagation()}>
    <button onClick={()=>go([])}>{t("portfolio")}</button>
    {steps.map((step,i)=><button key={i} title={step.label} aria-current={i===steps.length-1?"page":undefined}
      onClick={()=>go(steps.slice(0,i+1))}><ChevronRight aria-hidden size={14}/>{step.label}</button>)}
  </div>;
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const qty=abc&&byQty;
  const enough=report?.rows.filter(r=>r.currency===selected?.currency&&Number(r.amount)>0).length??0;
  const showABC=abc&&enough>1;
  const home=!focus&&!steps.length;
  const warning=selected&&basis!=="native"&&(selected.fallback||(basis==="erp"&&!selected.erp));
  const note=selected&&!background?t(basis==="native"?"spSplit":selected.erp?"spValued":
    selected.fallback?"rateGap":basis==="erp"?"spIncomplete":"rateBasis"):null;
  const controls=(plots?:React.ReactNode)=><div className="pp-controls">
    <div className="source-tabs pp-tabs">
      <button aria-pressed={tab==="home"&&!abc} onClick={()=>{if(qty)set(undefined);view("home");chartABC(false);setQty(false);inspect(false);if(!abc&&steps.length)go([]);}}>{t("spHome")}</button>
      {(abc||(!focus&&home)||enough>1)&&<button className="abc-toggle" aria-pressed={abc} onClick={()=>{
        if(qty)set(undefined);view("home");inspect(false);setQty(false);chartABC(true);
      }}>Pareto ABC</button>}
      {!focus&&<><button aria-pressed={tab==="erp"} onClick={()=>{chartABC(false);setQty(false);view("erp");go([]);}}>{t("erpAnalysis")}</button>
        <button aria-pressed={tab==="kr"} onClick={()=>{chartABC(false);setQty(false);view("kr");go([]);}}>{t("krTitle")}</button>
        <button aria-pressed={tab==="compare"} onClick={()=>{chartABC(false);setQty(false);view("compare");go([]);}}>{t("bcTitle")}</button>
        <button aria-pressed={tab==="ppv"} onClick={()=>{chartABC(false);setQty(false);view("ppv");go([]);}}>PPV</button></>}
    </div>
    {!qty&&tab!=="erp"&&tab!=="ppv"&&<div className="spend-basis">
      <label title={t("spBasis")}>
        <Coins size={16} aria-hidden/>
        <select aria-label={t("spBasis")} value={basis} onChange={e=>{set(undefined);chooseUnit("");chooseBasis(e.target.value as NonNullable<Slice["basis"]>);}}>
          <option value="erp">{t("spERP")}</option>
          <option value="budget">{currency} · {t("spBudget")}</option>
          <option value="native">{t("spRaw")}</option>
        </select>
      </label>
      {note&&!warning&&<button type="button" className="pp-explain" aria-label={note} title={note}
        aria-expanded={explain} onClick={()=>setExplain(!explain)}><Info size={16}/></button>}
      {plots}
      {note&&(warning||explain)&&<small role={warning?"status":undefined}>{note}</small>}
    </div>}
    {!background&&<>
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
    </>}
  </div>;
  return <section ref={root} className={"spend-view"+(!focus&&!steps.length&&!background&&!details?" pp-overview":"")} aria-busy={!background&&!report&&!failed}>
    {background&&controls()}
    <div key={tab} className="pp-stage">
    {tab==="ppv"?<PriceMonitor/>:tab==="erp"?<ErpReport inline organization={organization} expectedUser={expectedUser} update={update}/>:
     (tab==="compare"||tab==="kr")&&basis==="native"?<p>{t("krNative")}</p>:
     tab==="compare"?<SupplierComparison organization={organization} expectedUser={expectedUser} busy={busy} jump={jump}
       erp={basis==="erp"} currency={basis==="erp"?"EUR":currency} update={update}/>:
     tab==="kr"?<Kraljic inline erp={basis==="erp"} organization={organization}
        expectedUser={expectedUser} currency={basis==="erp"?"EUR":currency} update={update} busy={busy} jump={jump}/>:<>
    {steps.length>0&&(!focus&&trail?createPortal(crumbs,trail):crumbs)}
    {failed ? <button onClick={()=>reload(n=>n+1)}>{t("orgUnavailable")} · {t("refreshData")}</button> :
    !report ? <ChartLoading/> : <>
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
          if(busy||!report)return;
          const row=parts[index],label=rowLabel(row);
          if(report.kind==="category")go([...steps,{label,slice:{category:row.id}}]);
          else if(report.kind==="sub")go([...steps,{label,slice:{...slice,sub:row.id}}]);
          else if(row.code&&(report.kind==="item"||report.kind==="supplier"))go([...steps,{label,slice:{focus:{kind:report.kind,code:row.code}}}]);
          else if(!focus){chartABC(false);setQty(false);inspect(true);}
        }
        const plotted=parts.map((r,index)=>({index,value:Number(r.amount),label:rowLabel(r),
          share:denom>0&&Number(r.amount)>=0?ratio(r.amount):undefined}));
        const format=(v:number)=>amount(String(v),total.currency);
        const summary=(plots?:React.ReactNode)=><>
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
          {controls(plots)}
        </>;
        return <section key={total.currency} className="spend-slice">
          {details||abc&&parts.length<2?summary():abc?
            <Pareto quantity={byQty} key={body} split={!showABC} parts={plotted} format={format} visit={visit}>
              {summary()}
            </Pareto>:
            <SpendFlow summary={summary} history={target?.kind==="item"?report.history:[]} currency={total.currency}
            distribution={{rows:plotted,format,visit,preferred:views[report.kind],
              choose:mode=>setViews(v=>({...v,[report.kind]:mode})),items:report.kind==="item",
              title:t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind),
              single:parts.length===1&&report.kind==="sub"}}/>}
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
                {!demo&&report.kind==="item"&&r.code&&r.id!=="none"&&<button className="item-open18" title={t("itemOpen18")} aria-label={t("itemOpen18")+" "+r.code} disabled={busy} onClick={()=>jump({kind:"item",code:r.code},report.linked.find(l=>l.code===r.code)?.archived)}><ArrowUpRight size={16}/></button>}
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
          {target.kind==="supplier"&&<ArrowUpRight size={16}/>} {l.code} · {l.name}{l.archived && " · "+t("archivedSup")}
          <small>{report.rows.filter(r=>r.code===l.code).map(r=>amount(r.amount,r.currency)).join(" / ") || t("noLinkedOrders")}</small>
        </button>)}</div>
      </>}
    </>}
    {(!selected||failed)&&controls()}
    {home&&report&&!abc&&!details&&children}
    {!failed && report && (!steps.length || target) && <button className="primary po-launch" onClick={()=>open(true)}>{t("poBook")}</button>}
    </>}
    </div>
  </section>;
}
