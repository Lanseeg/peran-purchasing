import {categorySlice} from "./spend-classification";
import {SpendMenu} from "./SpendMenu";
import {ChartLine,EllipsisVertical,ChartNoAxesCombined,ChartColumn,ChartPie,LayoutPanelLeft} from "lucide-react";
import {createPortal,flushSync} from "react-dom";
import {PriceMonitor} from "./CardMetrics";
import {SpendFlow,type PlotMode} from "./ItemHistory";
import {AnimatedNumber} from "./Indicators";
import {ChartLoading,palette as colors} from "./Chart";
import dynamic from "next/dynamic";
import {SpendDetails} from "./SpendDetails";
import type {Segment} from "../db/segments";
import {ErpReport} from "./ErpReport";
import {Kraljic} from "./KraljicMatrix";
import {House,ArrowUpRight,ChevronRight,Coins,Info,UploadCloud} from "lucide-react";
import {Pareto} from "./Pareto";
import { createContext, useContext, useEffect, useState, useRef, useLayoutEffect } from "react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Favorite } from "./Personal";
import type { Focus, Report, Slice } from "../db/purchasing";
import { Display } from "./Personal";
import {ClipboardList} from "lucide-react";
import type { OrderContext } from "./OrderBook";

const SupplierComparison = dynamic(()=>import("./SupplierComparison"),{loading:ChartLoading});

type Tools = {
  analyse:(node?:Segment)=>void;
  classifyPending:()=>void;
  explore:(context:OrderContext)=>void;
  comparison?:boolean;
  supplierBar?:HTMLDivElement|null;
  taskbar?:HTMLDivElement|null;
  layer?:HTMLDivElement|null;
  trail?:HTMLDivElement|null;
  refreshWorkspace?:()=>void;imports?:()=>void;
  warn:(value:boolean)=>void;update?:object;target?:string;targetArchived?:boolean;organization:string;expectedUser:string;currency:string;busy:boolean;favorites:Favorite[];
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

type Step = {archived?:boolean;label:string;slice:Slice};
export function SpendView({focus,nodes=[],children}:{focus?:Focus;nodes?:Segment[];children?:React.ReactNode}) {
  const {organization,expectedUser,currency,jump,explore,busy,update,warn,imports,refreshWorkspace} = useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const demo = false;
  const {trail,target:entry}=useContext(DeskTools);
  const pending=!focus && entry==="none";
  const [steps,navigate] = useState<Step[]>(()=>pending?[{label:t("unclassified"),slice:{category:"none"}}]:[]);
  useLayoutEffect(()=>{
    if(trail)trail.scrollLeft=trail.scrollWidth;
  },[steps,trail]);
  const [timeChart,setTimeChart]=useState<"combined"|"bars"|"line">("combined");
  const [timeline,setTimeline]=useState<"monthly"|"annual"|null>("monthly");
  const [scope,chooseScope]=useState("");
  const branch=nodes.find(n=>n.id===scope);
  const family=branch?.level==="family"?branch.id:undefined;
  const scopeCategory=branch?.level==="category"?branch.id:undefined;
  const [views,setViews]=useState<Record<string,PlotMode>>({});
  const root=useRef<HTMLElement>(null);
  const {chart,animations} = useContext(Display);
  const leaving=useRef<{animation:Animation;commit:()=>void} | null>(null);
  useLayoutEffect(()=>()=>{leaving.current?.animation.cancel();leaving.current=null;},[]);
  // Keep the live canvas until the exit finishes. Rapid clicks replace the destination.
  function transition(commit:()=>void){
    const tree=root.current?.querySelector<HTMLElement>(".pp-tree");
    if(!tree?.animate||!animations||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      leaving.current?.animation.cancel();leaving.current=null;
      commit();return;
    }
    if(leaving.current){leaving.current.commit=commit;return;}
    const animation=tree.animate([
      {opacity:1,transform:"scale(1)",clipPath:"inset(0 round 6px)"},
      {opacity:0,transform:"scale(.94)",clipPath:"inset(6% 3% round 18px)"}
    ],{duration:190,easing:"cubic-bezier(.45,0,.8,.55)",fill:"forwards"});
    leaving.current={animation,commit};
    animation.onfinish=()=>{
      const pending=leaving.current;
      if(pending?.animation!==animation)return;
      leaving.current=null;
      flushSync(pending.commit);
      animation.cancel();
    };
  }
  const [percent,toggle] = useState(chart==="percent");
  useEffect(()=>toggle(chart==="percent"),[chart]);
  const [basis,chooseBasis]=useState<NonNullable<Slice["basis"]>>(currency==="EUR"?"erp":"budget");
  useEffect(()=>chooseBasis(currency==="EUR"?"erp":"budget"),[currency,organization]);
  const [explain,setExplain]=useState(false);
  const [unit,chooseUnit]=useState("");
  const [byQty,setQty]=useState(false);
  const [abc,chartABC]=useState(false);
  const [tab,view]=useState<"home"|"erp"|"kr"|"compare"|"ppv">("home");
  const [details,inspect]=useState(pending);
  const [retry,reload] = useState(0);
  const [failed,fail] = useState(false);
  const [report,set] = useState<Report>();
  const slice = steps.at(-1)?.slice ?? {};
  const target = slice.focus ?? focus;
  const background=tab!=="home";
  const portfolio=!focus&&!details&&!abc&&!target&&!slice.category&&!slice.sub;
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...slice,family,scopeCategory,timeline:portfolio,basis,focus:target,quantity:abc&&byQty}});
  // Bring the next plot into view on navigation.
  useLayoutEffect(()=>{
    if(focus)return;
    const scroller=root.current?.closest("article.spend > .content");
    if(scroller)scroller.scrollTop=0;
  },[focus,steps,views,tab,abc,byQty,basis,unit,details]);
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
  function go(next:Step[]){transition(()=>navigateTo(next));}
  function navigateTo(next:Step[]) {
    const uncoded=next.at(-1)?.slice.category==="none" || !!next.at(-1)?.slice.withoutItem;
    if(uncoded){chartABC(false);setQty(false);}
    inspect(uncoded);
    // Commit the trail immediately so even a slow request can be superseded.
    const scroller=root.current?.closest(".content");
    if(focus&&scroller&&root.current){
      scroller.scrollTop+=root.current.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10;
    }
    set(undefined);fail(false);navigate(next);reload(n=>n+1);
  }
  if (tab==="home" && !focus && !branch && !steps.length && !failed && report && !report.totals.length)
    return <section className="empty-spend">
      <UploadCloud size={30}/><strong role="status">{t("emptySpend")}</strong>
      <small>{t(imports?"emptyOrders":"emptyViewer")}</small>
      {imports && <button className="primary" disabled={busy} onClick={imports}>{t("importOrders")}</button>}
    </section>;
  function shortcut(entry:Focus,archived?:boolean){
    const title=t(entry.kind==="item"?"itemOpen18":"openVendor18");
    return <button className="item-open18" title={title} aria-label={title+" "+entry.code}
      disabled={busy} onClick={()=>jump(entry,archived)}><ArrowUpRight size={16}/></button>;
  }
  const crumbs=<div className="trail" onKeyDown={e=>e.stopPropagation()}>
    <button title={t("portfolio")} aria-label={t("portfolio")} onClick={()=>go([])}><House size={16}/></button>
    {steps.map((step,i)=><button key={i} title={step.label} aria-current={i===steps.length-1?"page":undefined}
      onClick={()=>go(steps.slice(0,i+1))}><ChevronRight aria-hidden size={14}/>{step.label}</button>)}
    {slice.focus&&shortcut(slice.focus,steps.at(-1)?.archived)}
  </div>;
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const qty=abc&&byQty;
  const enough=report?.rows.filter(r=>r.currency===selected?.currency&&Number(r.amount)>0).length??0;
  const showABC=abc&&enough>1;
  const home=!focus&&!steps.length;
  const warning=selected&&basis!=="native"&&(selected.fallback||(basis==="erp"&&!selected.erp));
  const note=selected&&!background?t(basis==="native"?"spSplit":selected.erp?"spValued":
    selected.fallback?"rateGap":basis==="erp"?"spIncomplete":"rateBasis"):null;
  const activePeriod=portfolio&&!background?timeline:null;
  const timeStyle=timeline==="annual"&&timeChart==="combined"?"bars":timeChart;
  function analysis(next:typeof tab|"abc",period:typeof timeline=null){
    if(next==="home"&&!focus){
      transition(()=>{
        setTimeline(period);
        view("home");
        if(!portfolio||background)navigateTo([]);
        chartABC(false);setQty(false);inspect(false);
      });
      return;
    }
    if(next===tab&&!abc&&!steps.length&&!details)return;
    transition(()=>{
      const pareto=next==="abc";
      if(qty)set(undefined);
      view(pareto?"home":next);
      if(details||(!pareto&&(next!=="home"||(!abc&&steps.length))))navigateTo([]);
      inspect(false);setQty(false);chartABC(pareto);
    });
  }
  function changeBasis(key:typeof basis){
    if(key!==basis)transition(()=>{set(undefined);chooseUnit("");chooseBasis(key);});
  }
  const analyses=(
    <div className="source-tabs pp-tabs">
      <button aria-pressed={tab==="home"&&!abc&&!activePeriod} onClick={()=>analysis("home")}>{t("spHome")}</button>
      {!focus&&(["monthly","annual"] as const).map(period=>
        <button key={period} aria-pressed={activePeriod===period} onClick={()=>analysis("home",period)}>
          {t(period==="monthly"?"monthlySpend":"annualSpend")}
        </button>)}
      {(abc||(!focus&&home)||enough>1)&&<button className="abc-toggle" aria-pressed={abc} onClick={()=>analysis("abc")}>Pareto ABC</button>}
      {!focus&&<><button aria-pressed={tab==="erp"} onClick={()=>analysis("erp")}>{t("erpAnalysis")}</button>
        <button aria-pressed={tab==="kr"} onClick={()=>analysis("kr")}>{t("krTitle")}</button>
        <button aria-pressed={tab==="compare"} onClick={()=>analysis("compare")}>{t("bcTitle")}</button>
        <button aria-pressed={tab==="ppv"} onClick={()=>analysis("ppv")}>PPV</button></>}
    </div>
  );
  const axes=<>
    {abc && <div className="source-tabs">
      <button aria-pressed={!byQty} onClick={()=>{set(undefined);setQty(false);reload(n=>n+1);}}>{t("abcSpend")}</button>
      <button aria-pressed={byQty} onClick={()=>{set(undefined);setQty(true);reload(n=>n+1);}}>{t("qtyOrdered")} &middot; {t("field_qty")}</button>
    </div>}
    {!focus && !details && <div className="source-tabs">
      {(["category","supplier","item"] as const).map(rank=><button key={rank}
        aria-pressed={!slice.focus && !slice.category && (slice.rank??"category")===rank}
        onClick={()=>go(rank==="category"?[]:[{label:t(rank),slice:{rank}}])}>
        {t(rank==="category"?"categoryLevel":rank)}</button>)}
    </div>}
  </>;
  const basisName=basis==="erp"?t("spERP"):basis==="native"?t("spRaw"):currency+" "+t("spBudget");
  const families=nodes.filter(n=>n.level==="family"&&(!n.archived||n.lines));
  const rail=(plots?:React.ReactNode,mode?:PlotMode)=><div className="sp-rail">
    <SpendMenu icon={ChartPie} label={t("spAnalysis")+" \u00b7 "+(activePeriod?t(activePeriod==="annual"?"annualSpend":"monthlySpend"):abc?"Pareto ABC":tab==="ppv"?"PPV":t(({home:"spHome",kr:"krTitle",compare:"bcTitle",erp:"erpAnalysis"} as const)[tab]))}>
      {analyses}
    </SpendMenu>
    {activePeriod?<SpendMenu icon={timeStyle==="combined"?ChartNoAxesCombined:timeStyle==="line"?ChartLine:ChartColumn}
      label={t("spChart")+" \u00b7 "+t("plot_"+timeStyle)}>
      <div className="pp-views">
        {(["bars","line","combined"] as const).map(style=>style==="combined"&&activePeriod==="annual"?null:
          <button key={style} aria-pressed={timeStyle===style} onClick={()=>setTimeChart(style)}>
            {style==="combined"?<ChartNoAxesCombined size={16}/>:style==="line"?<ChartLine size={16}/>:<ChartColumn size={16}/>}
            {t("plot_"+style)}
          </button>)}
      </div>
    </SpendMenu>:mode&&<SpendMenu icon={mode==="tree"?LayoutPanelLeft:mode==="bars"?ChartColumn:ChartPie}
      label={t("spChart")+" \u00b7 "+t("plot_"+mode)}>{plots}</SpendMenu>}
    {!focus&&!background&&!details&&!!families.length&&<select className="sp-family" aria-label={t("familyLevel")} value={branch?.id??""}
      onChange={e=>{const id=e.target.value;transition(()=>{chooseScope(id);navigateTo([]);chooseUnit("");});}}>
      <option value="">{t("allSpendFamilies")}</option>
      {families.map(f=><optgroup key={f.id} label={f.name}>
        <option value={f.id}>{f.name}</option>
        {nodes.filter(n=>n.level==="category"&&n.parent===f.id&&n.lines).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </optgroup>)}
    </select>}
    {!qty&&tab!=="erp"&&tab!=="ppv"&&<SpendMenu icon={EllipsisVertical} label={t("spBasis")+" "+basisName}>
      {(["erp","budget","native"] as const).map(key=><button key={key} aria-pressed={basis===key}
        onClick={()=>changeBasis(key)}>
        {key==="erp"?t("spERP"):key==="native"?t("spRaw"):currency+" \u00b7 "+t("spBudget")}
      </button>)}
      {note&&<small>{note}</small>}
      {!background&&!details&&<button aria-pressed={percent} onClick={()=>toggle(!percent)}>{t("flipShare")}</button>}
    </SpendMenu>}
  </div>;
  const frame=focus?undefined:(plot:React.ReactNode,plots?:React.ReactNode,mode?:PlotMode)=>
    <div className={plot?"sp-visual":"sp-inline"}>{rail(plots,mode)}{plot}</div>;
  const controls=(plots?:React.ReactNode)=>focus?<div className="pp-controls">
    {analyses}
    {!qty&&tab!=="erp"&&tab!=="ppv"&&<div className="spend-basis">
      <label title={t("spBasis")}>
        <Coins size={16} aria-hidden/>
        <select aria-label={t("spBasis")} value={basis} onChange={e=>changeBasis(e.target.value as typeof basis)}>
          <option value="erp">{t("spERP")}</option>
          <option value="budget">{currency} &middot; {t("spBudget")}</option>
          <option value="native">{t("spRaw")}</option>
        </select>
      </label>
      {note&&!warning&&<button type="button" className="pp-explain" aria-label={note} title={note}
        aria-expanded={explain} onClick={()=>setExplain(!explain)}><Info size={16}/></button>}
      {plots}
      {note&&(warning||explain)&&<small role={warning?"status":undefined}>{note}</small>}
    </div>}
    {axes}
  </div>:<div className="sp-inline">{rail()}{!background&&axes}</div>;
  return <section ref={root} className={"spend-view"+(!focus?" sp-main":"")} aria-busy={!background&&!report&&!failed}>
    {background&&controls()}
    {!background&&!focus&&(!selected||failed)&&<div className="sp-inline">
      {rail()}
    </div>}
    <div key={tab} className="pp-stage">
    {tab==="ppv"?<PriceMonitor/>:tab==="erp"?<ErpReport inline organization={organization} expectedUser={expectedUser} update={update}/>:
     (tab==="compare"||tab==="kr")&&basis==="native"?<p>{t("krNative")}</p>:
     tab==="compare"?<SupplierComparison organization={organization} expectedUser={expectedUser} busy={busy} jump={jump}
       erp={basis==="erp"} currency={basis==="erp"?"EUR":currency} update={update}/>:
     tab==="kr"?<Kraljic inline erp={basis==="erp"} organization={organization}
        expectedUser={expectedUser} currency={basis==="erp"?"EUR":currency} update={update} busy={busy} jump={jump}/>:<>
    {details&&branch&&<small>{branch.name}</small>}
    {steps.length>0&&(trail?createPortal(crumbs,trail):crumbs)}
    {failed ? <button onClick={()=>reload(n=>n+1)}>{t("orgUnavailable")} · {t("refreshData")}</button> :
    !report ? <ChartLoading/> : <>
      {(focus || branch || steps.length>0) && !report.totals.length && <p>{t(slice.category==="none"?"spDone":"noLinkedOrders")}</p>}
      {report.totals.length>1 && <div className="source-tabs">
        {report.totals.map(r=><button key={r.currency} aria-pressed={selected===r} onClick={()=>{if(selected!==r)transition(()=>chooseUnit(r.currency));}}>{r.currency}</button>)}
      </div>}
      {report.totals.filter(r=>r===selected).map(total=>{
        const parts = report.rows.filter(r=>r.currency===total.currency);
        const rowLabel=(r:typeof parts[number])=>report.kind==="item"&&r.id==="none"?t("noItemCode"):!r.name?t("unclassified"):
          report.kind==="category"&&r.code.startsWith("ERP · ")?r.name:[r.code,r.name].filter(Boolean).join(" · ");
        const denom = Number(total.amount);
        const ratio = (value:string)=>denom ? Number(value)*100/denom : 0;
        function visit(index:number){
          if(busy||!report)return;
          const row=parts[index],label=rowLabel(row);
          if(report.kind==="category")go([...steps,{label,slice:categorySlice(nodes,row.id)}]);
          else if(report.kind==="sub")go([...steps,{label,slice:{...slice,sub:row.id}}]);
          else if(report.kind==="item"&&row.id==="none")go([...steps,{label,slice:{...slice,withoutItem:true}}]);
          else if(row.code&&(report.kind==="item"||report.kind==="supplier"))go([...steps,{label,archived:report.linked.find(l=>l.code===row.code)?.archived,slice:{focus:{kind:report.kind,code:row.code}}}]);
          else if(!focus)transition(()=>{chartABC(false);setQty(false);inspect(true);});
        }
        function rowShortcut(index:number){
          const row=parts[index];
          if(!report||demo||!row.code||row.id==="none"||(report.kind!=="item"&&report.kind!=="supplier"))return null;
          return shortcut({kind:report.kind,code:row.code},report.linked.find(l=>l.code===row.code)?.archived);
        }
        const plotted=parts.map((r,index)=>({index,value:Number(r.amount),label:rowLabel(r),
          share:denom>0&&Number(r.amount)>=0?ratio(r.amount):undefined}));
        const format=(v:number)=>amount(String(v),total.currency);
        const summary=(plots?:React.ReactNode)=><>
          <div className={focus?"pp-flow":"sp-summary"}>
          <div className="sp-order-total">
          <button className="sp-orders" title={t("poBook")} aria-label={t("poBook")} onClick={()=>explore({
                basis,focus:target,withoutItem:slice.withoutItem,family,category:slice.category??scopeCategory,sub:slice.sub,label:[branch?.name,...steps.map(s=>s.label)].filter(Boolean).join(" \u203a "),
                currency:!qty&&(basis==="native"||selected?.fallback)?selected?.currency:undefined
          })}><ClipboardList size={17}/></button>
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
          </div></div>
          {focus?controls(plots):<div className="sp-axes">{axes}</div>}
          </div>
          {!focus&&warning&&<small className="sp-warning" role="status">{note}</small>}
        </>;
        return <section key={total.currency} className="spend-slice">
          {details||abc&&parts.length<2?<>{frame?.(null)}{summary()}</>:abc?
            <Pareto shortcut={rowShortcut} frame={frame} quantity={byQty} key={body} split={!showABC} parts={plotted} format={format} visit={visit}>
              {summary()}
            </Pareto>:
            <SpendFlow key={body+total.currency+timeline} timeStyle={timeStyle} timeline={portfolio?timeline:undefined} transition={transition} frame={frame} summary={summary} history={portfolio||target?.kind==="item"?report.history:[]} currency={total.currency}
            distribution={{rows:plotted,format,visit,preferred:views[report.kind],
              choose:mode=>transition(()=>setViews(v=>({...v,[report.kind]:mode}))),items:report.kind==="item",
              title:t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind),
              single:parts.length===1&&report.kind==="sub"}}/>}
          {details&&(!focus||slice.withoutItem)&&<button className="pp-inspect" onClick={()=>go(steps.slice(0,-1))}>{t("spReturn")}</button>}
          {details&&(!focus||slice.withoutItem)&&!qty&&<SpendDetails vendor={(code,archived)=>jump({kind:"supplier",code},archived)} key={body+total.currency} organization={organization} expectedUser={expectedUser}
            slice={{...slice,family,scopeCategory,basis,focus:target}} iso={total.currency} currency={currency} nodes={nodes}
            unclassified={slice.category==="none"} jump={code=>jump({kind:"item",code})} refresh={refreshWorkspace??(()=>go(steps))}/>}
          {abc&&!showABC&&<small>{t(enough?"spOnly":"abcNone")}</small>}
          {!details&&!showABC && slice.category!=="none" && <strong>{t(report.kind==="category"?"categoryLevel":report.kind==="sub"?"subLevel":report.kind)}</strong>}
          {!details&&!showABC && slice.category!=="none" && <div className="share-list" key={JSON.stringify(slice)}>
            {parts.map((r,i)=>{
              const label = rowLabel(r);
              return <div key={r.id}>
                <i style={{background:colors[i%colors.length]}}/>
                <button disabled={busy || (r.id==="none" && report.kind==="supplier")}
                  onClick={()=>visit(i)}>{label}</button>
                {rowShortcut(i)}
                <button title={t("flipShare")} onClick={()=>toggle(!percent)}>
                  {percent ? denom ? ratio(r.amount).toLocaleString(locale,{maximumFractionDigits:2})+" %" : "—" :
                    amount(r.amount,r.currency)}
                </button>
              </div>;
            })}
          </div>}
        </section>;
      })}

    </>}
    {focus&&(!selected||failed)&&controls()}
    {home&&!branch&&report&&!abc&&!details&&children}
    </>}
    </div>
  </section>;
}
