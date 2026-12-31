import {WindowTrail} from "./WindowTrail";
import {useBranchColors} from "./useBranchColors";
import {useMemo} from "react";
import {siteColor,siteLabel} from "./site-series";
import {categorySeries} from "./order-history";
import {readAnalysis,rememberAnalysis,readGroupings,rememberGrouping,type Groupings,spendAxes} from "./spend-preference";
import {Loading} from "./Loading";
import {availableAxes,branchSlice} from "./spend-classification";
import {SpendMenu} from "./SpendMenu";
import {Sigma,FolderTree,Tags,Users,Package,MapPin,MapPinned,Layers3,ChartLine,EllipsisVertical,ChartNoAxesCombined,ChartColumn,ChartPie,LayoutPanelLeft} from "lucide-react";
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
import {House,ArrowUpRight,Coins,Info,UploadCloud} from "lucide-react";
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
  plants?:import("../db/workspace").Overview["plants"];
  period?:number;
  plant?:string;
  rememberYear?:(year?:number)=>void;
  analyse:(node?:Segment)=>void;
  classifyPending:()=>void;
  openMappings:(node:string)=>void;
  mappingRequest?:{node:string};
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

const PlantMap=dynamic(()=>import("./PlantMap"),{ssr:false});
type Step = {startClassifying?:boolean;axis?:import("./spend-preference").SpendAxis;group?:string;archived?:boolean;label:string;slice:Slice};
export function SpendView({focus,nodes=[],children}:{focus?:Focus;nodes?:Segment[];children?:React.ReactNode}) {
  const {organization,expectedUser,currency,jump,explore,openMappings,busy,update,warn,imports,refreshWorkspace} = useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const demo = false;
  const {plants=[],plant:siteFilter="",period,trail,target:entry}=useContext(DeskTools);
  const pending=!focus && entry==="none";
  const {inherited:branchColors}=useBranchColors(organization,expectedUser,nodes);
  const preference="peran.spend.analysis.v1."+expectedUser+"."+organization;
  const axisKey="peran.spend.axis.v1."+expectedUser+"."+organization;
  const [groupings,setGroupings]=useState(()=>readGroupings(axisKey));
  function chooseGrouping<K extends keyof Groupings>(view:K,value:Groupings[K]){
    setGroupings(previous=>({...previous,[view]:value}));
    if(expectedUser&&!focus)rememberGrouping(axisKey,view,value);
  }
  const [initial]=useState(()=>focus||pending||!expectedUser?"home":readAnalysis(preference));
  const amountPosition=useRef(0),ordersPosition=useRef(0),linesPosition=useRef(0);
  const vendorPosition=useRef(0),itemPosition=useRef(0),familyPosition=useRef(0),sitePosition=useRef(0);
  const [steps,navigate] = useState<Step[]>(()=>pending?[{label:t("unclassified"),slice:{category:"none"}}]:[]);
  const ppvSites=groupings.ppv==="plants";
  const timeLabels={total:"timeTotal",family:"timeByFamily",category:"timeByCategory",plants:"timeBySite"} as const;
  const [timeChart,setTimeChart]=useState<"combined"|"bars"|"line">("combined");
  const [timeline,setTimeline]=useState<"monthly"|"annual"|null>(initial==="monthly"||initial==="annual"?initial:null);
  const [scope,chooseScope]=useState("");
  const [scopeAxis,setScopeAxis]=useState<Step["axis"]>();
  const branch=nodes.find(n=>n.id===scope);
  const family=branch?.level==="family"?branch.id:undefined;
  const scopeCategory=branch?.level==="category"?branch.id:undefined;
  const [views,setViews]=useState<Record<string,PlotMode>>({});
  const root=useRef<HTMLElement>(null);
  const {chart,animations} = useContext(Display);
  const drillExit=useRef<Animation|null>(null);
  useLayoutEffect(()=>()=>{drillExit.current?.cancel();},[]);
  const [percent,toggle] = useState(chart==="percent");
  useEffect(()=>toggle(chart==="percent"),[chart]);
  const [basis,chooseBasis]=useState<NonNullable<Slice["basis"]>>(currency==="EUR"?"erp":"budget");
  useEffect(()=>chooseBasis(currency==="EUR"?"erp":"budget"),[currency,organization]);
  const [explain,setExplain]=useState(false);
  const [unit,chooseUnit]=useState("");
  const [byQty,setQty]=useState(false);
  const [abc,chartABC]=useState(initial==="abc");
  const [tab,view]=useState<"home"|"erp"|"kr"|"compare"|"ppv"|"sites">(initial==="monthly"||initial==="annual"||initial==="abc"?"home":initial);
  const [details,inspect]=useState(pending);
  const [retry,reload] = useState(0);
  const [failed,fail] = useState(false);
  const [loaded,set] = useState<{book:Report & {directOnly?:boolean};period?:number;group?:string;treeParent?:string;portfolio:boolean;target?:Focus;details:boolean;home:boolean;body:string}>();
  const report=loaded?.book;
  const [loading,wait]=useState(true);
  const [siteMaps,setSiteMaps]=useState({home:false,sites:true});
  const bySite=tab==="sites";
  const rankView=bySite?"sites":abc?"abc":"home";
  const axis=groupings[rankView];
  const timeBy=timeline?groupings[timeline]:"total";
  const splitTime=timeBy!=="total";
  const siteIndex=steps.findIndex(step=>step.slice.plant);
  const pathSite=steps[siteIndex]?.slice.plant;
  useLayoutEffect(()=>{
    if(pathSite&&pathSite!==siteFilter)navigateTo(steps.slice(0,siteIndex));
  },[siteFilter]);
  const chosen=plants.find(p=>p.id===siteFilter);
  const plant=pathSite??chosen?.id;
  const last=steps.at(-1);
  const scopedRoot:Slice=branch?branchSlice(nodes,branch.id):{rank:axis};
  const grouping:Slice=last?.slice??(focus?{}:scopedRoot);
  const localAxis=last?last.axis:branch?scopeAxis??axis:undefined;
  const regroup=localAxis==="plants"||localAxis==="supplier"||localAxis==="item"?localAxis:undefined;
  const slice:Slice={...grouping,plant,year:period,
    rank:localAxis&&!grouping.treeParent&&!grouping.sub&&!grouping.focus?localAxis:grouping.rank};
  const target = slice.focus ?? focus;
  const background=tab!=="home"&&!bySite;
  const portfolio=!bySite&&!focus&&!details&&!abc&&!target&&!slice.category&&(!steps.length||!slice.sub&&!slice.treeParent);
  const body = JSON.stringify({action:"purchasing",expectedUser,organization,demo,currency,slice:{...slice,autoDirect:!!slice.treeParent&&!localAxis&&!details&&!abc&&!focus,regroup,family,scopeCategory,timeline:portfolio&&!!timeline,timelineBy:timeline?timeBy:"total",basis,focus:target,quantity:abc&&byQty}});
  // Bring the next plot into view on navigation.
  useLayoutEffect(()=>{
    if(focus)return;
    const scroller=root.current?.closest("article.spend > .content");
    if(scroller)scroller.scrollTop=0;
  },[focus,steps,views,tab,abc,byQty,basis,unit,details,siteFilter]);
  // Keep the old plot visible at the end of its exit until the response is ready.
  useLayoutEffect(()=>{
    const exit=drillExit.current;
    if(!exit || (loading&&!failed&&!background))return;
    drillExit.current=null;
    const plot=root.current?.querySelector(".pp-chart");
    if(!failed&&!background&&plot&&(exit.effect as KeyframeEffect)?.target===plot){
      exit.reverse();
      exit.onfinish=()=>exit.cancel();
    }else exit.cancel();
  },[loading,failed,background]);
  // Abort before the next paint, including when a breadcrumb interrupts a request.
  useLayoutEffect(()=>{
    if (background) return;
    const request = new AbortController();
    const closing=drillExit.current?.finished.catch(()=>undefined);
    const timeout = setTimeout(()=>{fail(true);warn(true);request.abort();},20000);
    if(focus)set(undefined);
    wait(true);
    fail(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:request.signal})
      .then(async r=>{
        if (!r.ok) throw Error();
        const data = await r.json();
        if(closing)await closing;
        if (request.signal.aborted)return;
        set({book:data.book,period,treeParent:slice.treeParent,group:steps.at(-1)?.group,portfolio,target,details,home:!focus&&!steps.length,body});
        wait(false);
      }).catch(()=>{if (!request.signal.aborted) {fail(true);warn(true);}}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);request.abort();};
  },[body,retry,update,background]);
  const locale = i18n.language==="fr"?"fr-FR":"en-GB";
  const amount = (v:string,c:string)=>abc&&byQty ? Number(v).toLocaleString(locale,{maximumFractionDigits:6})+" "+c : new Intl.NumberFormat(locale,{style:"currency",currency:c,
    minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
  function go(next:Step[]){
    if(JSON.stringify(next)===JSON.stringify(steps))return;
    const plot=root.current?.querySelector<HTMLElement>(".sp-visual > .pp-chart");
    if(!focus&&plot?.animate&&animations&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      drillExit.current?.cancel();
      drillExit.current=plot.animate([
        {opacity:1,transform:"scale(1)",clipPath:"inset(0 round 4px)"},
        {opacity:.36,transform:"scale(.94)",clipPath:"inset(5% 3% round 18px)"}
      ],{duration:180,easing:"cubic-bezier(.22,.7,.25,1)",fill:"forwards"});
    }
    // Start the request in parallel, even on a slow connection.
    navigateTo(next);
  }
  function navigateTo(next:Step[]) {
    const uncoded=next.at(-1)?.slice.category==="none" || !!next.at(-1)?.slice.withoutItem;
    if(uncoded){chartABC(false);setQty(false);}
    inspect(uncoded);
    // Commit the trail immediately so even a slow request can be superseded.
    const scroller=root.current?.closest(".content");
    if(focus&&scroller&&root.current){
      scroller.scrollTop+=root.current.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10;
    }
    fail(false);navigate(next);reload(n=>n+1);
  }
  const selected=report?.totals.find(r=>r.currency===unit)??report?.totals[0];
  const missing=t("unclassified");
  const categoryPlots=useMemo(()=>{
    if(!splitTime||!timeline||!loaded?.portfolio||!selected||loaded.book.timelineBy!==timeBy)return;
    const index=new Map(nodes.map(n=>[n.id,n]));
    const names=new Set<string>(),duplicates=new Set<string>();
    for(const n of nodes)if(n.level===timeBy){
      if(names.has(n.name))duplicates.add(n.name);
      names.add(n.name);
    }
    const series=categorySeries(loaded.book.categoryHistory,loaded.book.history,selected.currency,timeline==="annual"?"year":"month");
    return series.map(({id,values},i)=>{
      if(timeBy==="plants")return {id,label:siteLabel(id,plants),color:siteColor(id),values};
      const node=index.get(id),parent=index.get(node?.parent??"");
      const label=node&&duplicates.has(node.name)&&parent?parent.name+" · "+node.name:node?.name??missing;
      return {id,label,values,color:branchColors.get(id)??colors[i]??"hsl("+Math.round(i*137.508%360)+",62%,61%)"};
    });
  },[splitTime,timeBy,plants,timeline,loaded,selected,nodes,missing,branchColors]);
  if ((!period||!plants.length) && !chosen && tab==="home" && !focus && !branch && !steps.length && !loading && !failed && report && !report.totals.length)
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
  // Embedded charts already have a directory Home. Keep the original record
  // as the first navigable step, including in the collapsed menu.
  const labels=steps.map(step=>step.label);
  if(focus)labels.unshift(focus.code);
  const crumbs=<WindowTrail labels={labels} visit={i=>go(steps.slice(0,focus?i:i+1))}
    home={!focus&&<button title={t("portfolio")} aria-label={t("portfolio")} onClick={()=>go([])}><House size={16}/></button>}
    shortcut={slice.focus&&shortcut(slice.focus,steps.at(-1)?.archived)}/>;
  const qty=abc&&byQty;
  const enough=report?.rows.filter(r=>r.currency===selected?.currency&&Number(r.amount)>0).length??0;
  const showABC=abc&&enough>1;
  const home=!focus&&!steps.length;
  const blocked=!qty&&basis!=="native"&&selected?.fallback;
  const warning=selected&&basis!=="native"&&(selected.fallback||(basis==="erp"&&!selected.erp));
  const note=selected&&!background?t(basis==="native"?"spSplit":selected.erp?"spValued":
    selected.fallback?"fxBlocked":basis==="erp"?"spIncomplete":"rateBasis"):null;
  const activePeriod=portfolio&&!background?timeline:null;
  const timeStyle=(timeline==="annual"||splitTime)&&timeChart==="combined"?"bars":timeChart;
  function analysis(next:typeof tab|"abc",period:typeof timeline=null){
    if(next!=="home")setTimeline(null);
    if(!focus&&expectedUser)rememberAnalysis(preference,next==="home"?period??"home":next);
    if(next==="home"&&!focus){
      setTimeline(period);
      view("home");
      if(!portfolio||background)navigateTo([]);
      chartABC(false);setQty(false);inspect(false);
      return;
    }
    if(next===tab&&!abc&&!steps.length&&!details)return;
    const pareto=next==="abc";
    if(!focus&&pareto&&steps.length)navigateTo([]);
    if(qty)set(undefined);
    view(pareto?"home":next);
    if(details||(!pareto&&(next!=="home"||(!abc&&steps.length))))navigateTo([]);
    inspect(false);setQty(false);chartABC(pareto);
  }
  function changeBasis(key:typeof basis){
    if(key!==basis){chooseUnit("");chooseBasis(key);}
  }
  const analyses=(
    <div className="source-tabs pp-tabs">
      <button aria-pressed={tab==="home"&&!abc&&!activePeriod} onClick={()=>analysis("home")}>{t("spHome")}</button>
      {!focus&&(["monthly","annual"] as const).map(period=>
        <button key={period} aria-pressed={activePeriod===period} onClick={()=>analysis("home",period)}>
          {t(period==="monthly"?"monthlySpend":"annualSpend")}
        </button>)}
      {(abc||(!focus&&home)||enough>1)&&<button className="abc-toggle" aria-pressed={abc} onClick={()=>analysis("abc")}>Pareto ABC</button>}
      {!focus&&<><button aria-pressed={tab==="sites"} onClick={()=>analysis("sites")}>{t("plants")}</button>
        <button aria-pressed={tab==="erp"} onClick={()=>analysis("erp")}>{t("erpAnalysis")}</button>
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
  </>;
  const icons={total:Sigma,family:FolderTree,category:Tags,supplier:Users,item:Package,plants:MapPin};
  const groupingButton=(key:keyof typeof icons,label:string,pressed:boolean,click:()=>void)=>{
    const Icon=icons[key];
    return <button type="button" key={key} title={label} aria-label={label} aria-pressed={pressed} onClick={click}>
      <Icon size={17} aria-hidden="true"/>
    </button>;
  };
  // Follow the displayed data on drill-down, without changing the saved root.
  const currentAxis=report?.kind==="sub"?"category":report?.kind??axis;
  const groupButtons=tab==="ppv"?
    (["total","plants"] as const).map(key=>groupingButton(key,t(timeLabels[key]),ppvSites===(key==="plants"),()=>chooseGrouping("ppv",key))):
    activePeriod?(["total","family","category","plants"] as const).map(key=>
      groupingButton(key,t(timeLabels[key]),timeBy===key,()=>chooseGrouping(activePeriod,key))):
    !background&&!details&&!focus?availableAxes(spendAxes,grouping,!!pathSite).map(rank=>{
      const label=t(rank==="family"?"families":rank==="category"?"categories23":rank);
      return groupingButton(rank,label,currentAxis===rank,()=>{
        if(last)go([...steps.slice(0,-1),{...last,axis:rank}]);
        else if(branch)setScopeAxis(rank);
        else chooseGrouping(rankView,rank);
      });
    }):null;
  const basisName=basis==="erp"?t("spERP"):basis==="native"?t("spRaw"):currency+" "+t("spBudget");
  const families=nodes.filter(n=>n.level==="family"&&(!n.archived||n.lines));
  const rail=(plots?:React.ReactNode,mode?:PlotMode|"map")=><div className="sp-rail">
    <SpendMenu icon={Layers3} label={t("spAnalysis")+" \u00b7 "+(activePeriod?t(activePeriod==="annual"?"annualSpend":"monthlySpend"):abc?"Pareto ABC":tab==="ppv"?"PPV":t(({home:"spHome",kr:"krTitle",compare:"bcTitle",erp:"erpAnalysis",sites:"plants"} as const)[tab]))}>
      {analyses}
    </SpendMenu>
    {activePeriod?<SpendMenu icon={timeStyle==="combined"?ChartNoAxesCombined:timeStyle==="line"?ChartLine:ChartColumn}
      label={t("spChart")+" \u00b7 "+t("plot_"+timeStyle)}>
      <div className="pp-views">
        {(["bars","line","combined"] as const).map(style=>style==="combined"&&(activePeriod==="annual"||splitTime)?null:
          <button key={style} aria-pressed={timeStyle===style} onClick={()=>setTimeChart(style)}>
            {style==="combined"?<ChartNoAxesCombined size={16}/>:style==="line"?<ChartLine size={16}/>:<ChartColumn size={16}/>}
            {t("plot_"+style)}
          </button>)}
      </div>
    </SpendMenu>:mode&&<SpendMenu icon={mode==="map"?MapPinned:mode==="tree"?LayoutPanelLeft:mode==="bars"?ChartColumn:ChartPie}
      label={t("spChart")+" \u00b7 "+t(mode==="map"?"plantMap":"plot_"+mode)}>{plots}</SpendMenu>}
    {!focus&&!background&&!details&&!!families.length&&<select className="sp-family" aria-label={t("familyLevel")} value={branch?.id??""}
      onChange={e=>{const id=e.target.value;chooseScope(id);setScopeAxis(undefined);navigateTo([]);chooseUnit("");}}>
      <option value="">{t("allSpendFamilies")}</option>
      {families.map(f=><optgroup key={f.id} label={f.name}>
        <option value={f.id}>{f.name}</option>
        {nodes.filter(n=>n.level==="category"&&n.parent===f.id&&n.lines).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </optgroup>)}
    </select>}
    {groupButtons&&<div className="sp-grouping" data-motion={animations} role="group" aria-label={t("spGroup")}>{groupButtons}</div>}
    {!qty&&tab!=="erp"&&tab!=="ppv"&&<SpendMenu icon={EllipsisVertical} label={t("spBasis")+" "+basisName}>
      {(["erp","budget","native"] as const).map(key=><button key={key} aria-pressed={basis===key}
        onClick={()=>changeBasis(key)}>
        {key==="erp"?t("spERP"):key==="native"?t("spRaw"):currency+" \u00b7 "+t("spBudget")}
      </button>)}
      {note&&<small>{note}</small>}
      {!background&&!details&&<button aria-pressed={percent} onClick={()=>toggle(!percent)}>{t("flipShare")}</button>}
    </SpendMenu>}
  </div>;
  const frame=focus?undefined:(plot:React.ReactNode,plots?:React.ReactNode,mode?:PlotMode|"map")=>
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
      {note&&!blocked&&(warning||explain)&&<small role={warning?"status":undefined}>{note}</small>}
    </div>}
    {axes}
  </div>:<div className="sp-inline">{rail()}{!background&&axes}</div>;
  return <section ref={root} className={"spend-view"+(!focus?" sp-main":"")} aria-busy={!background&&loading&&!failed}>
    {background&&controls()}
    {background&&chosen&&<small>{chosen.code} · {chosen.name}</small>}
    {!background&&!focus&&(!selected||failed)&&<div className="sp-inline">
      {rail()}
    </div>}
    <div key={tab+siteFilter} className="pp-stage">
    {tab==="ppv"?<PriceMonitor bySite={ppvSites} plant={plant} key={String(period)+plant} period={period}/>:tab==="erp"?<ErpReport plant={plant} period={period} inline organization={organization} expectedUser={expectedUser} update={update}/>:
     (tab==="compare"||tab==="kr")&&basis==="native"?<p>{t("krNative")}</p>:
     tab==="compare"?<SupplierComparison plant={plant} period={period} organization={organization} expectedUser={expectedUser} busy={busy} jump={jump}
       erp={basis==="erp"} currency={basis==="erp"?"EUR":currency} update={update}/>:
     tab==="kr"?<Kraljic plant={plant} period={period} inline erp={basis==="erp"} organization={organization}
        expectedUser={expectedUser} currency={basis==="erp"?"EUR":currency} update={update} busy={busy} jump={jump}/>:<>
    {details&&branch&&<small>{branch.name}</small>}
    {steps.length>0&&(trail?createPortal(crumbs,trail):crumbs)}
    {failed ? <button onClick={()=>reload(n=>n+1)}>{t("orgUnavailable")} · {t("refreshData")}</button> :
    blocked&&report ? <>
      {controls()}
      <div className="sp-warning" role="status">{t("fxBlocked")} <b>{[...new Set(report.totals.flatMap(r=>r.gaps?.split(", ")??[]))].sort().join(", ")}</b></div>
      <button onClick={()=>changeBasis("native")}>{t("spRaw")}</button>
    </> : !report ? focus?<ChartLoading/>:<><Loading shape="chart"/><Loading shape="review"/></> : <>
      {(period || chosen || focus || branch || steps.length>0) && !report.totals.length && <p>{t(slice.category==="none"?"spDone":"noLinkedOrders")}</p>}
      {(qty||basis==="native")&&report.totals.length>1 && <div className="source-tabs">
        {report.totals.map(r=><button key={r.currency} aria-pressed={selected===r} onClick={()=>{if(selected!==r)chooseUnit(r.currency);}}>{r.currency}</button>)}
      </div>}
      {report.totals.filter(r=>r===selected).map(total=>{
        const inCategory=report.kind==="item"&&!!(slice.sub||slice.treeParent);
        const title=t(report.kind==="family"?"families":report.kind==="category"?"categories23":report.kind==="sub"?"subLevel":report.kind);
        const viewKey=inCategory?loaded.group+":"+report.kind:report.kind;
        const siteTab=bySite?"sites":"home";
        const parts = report.rows.filter(r=>r.currency===total.currency);
        const rowLabel=(r:typeof parts[number])=>report.kind==="item"&&r.id==="none"?t("noItemCode"):!r.name?t("unclassified"):
          (report.kind==="category"||report.kind==="sub")&&r.id===loaded.treeParent?t("branchDirectSpend"):
          report.kind==="category"?(r.code&&r.name!==r.code&&!r.code.startsWith("ERP · ")?r.name+" · "+r.code:r.name):
          report.kind==="plants"&&r.name===r.code?r.code:[r.external_code||r.code,r.name].filter(Boolean).join(" · ");
        const denom = Number(total.amount);
        const ratio = (value:string)=>denom ? Number(value)*100/denom : 0;
        function visit(index:number){
          if(busy||loading||!report)return;
          const row=parts[index],label=rowLabel(row),group=report.kind+":"+row.id;
          if(report.kind==="plants"){
            const scoped=grouping.treeParent||grouping.sub||grouping.focus||grouping.category;
            go([...steps,{label,group,slice:{...(scoped?grouping:{rank:"family" as const}),plant:row.id}}]);
          }
          else if(report.kind==="family"||report.kind==="category"||report.kind==="sub")
            go([...steps,{label,group,slice:row.id===slice.treeParent&&!row.items
              ?{sub:row.id,withoutItem:true}:branchSlice(nodes,row.id,slice.treeParent)}]);
          else if(report.kind==="item"&&row.id==="none")go([...steps,{label,group,slice:{...slice,withoutItem:true}}]);
          else if(row.code&&(report.kind==="item"||report.kind==="supplier"))go([...steps,{label,group,archived:report.linked.find(l=>l.code===row.code)?.archived,slice:{...grouping,focus:{kind:report.kind,code:row.code}}}]);
          else if(!focus){chartABC(false);setQty(false);inspect(true);}
        }
        const mappingShortcut=(id:string)=><button type="button" className="sp-orders" disabled={loading||busy}
          aria-label={t("reclassDirect")} title={t("reclassDirect")} onClick={()=>openMappings(id)}><FolderTree size={16}/></button>;
        function rowShortcut(index:number){
          const row=parts[index];
          if(!demo&&row.id===loaded?.treeParent&&(report?.kind==="category"||report?.kind==="sub"))return mappingShortcut(row.id);
          if(!report||demo||!row.code||row.id==="none"||(report.kind!=="item"&&report.kind!=="supplier"))return null;
          return shortcut({kind:report.kind,code:row.code},report.linked.find(l=>l.code===row.code)?.archived);
        }
        const plotted=parts.map((r,index)=>({index,color:report.kind==="plants"?siteColor(r.code):report.kind==="family"||report.kind==="category"||report.kind==="sub"?branchColors.get(r.id):undefined,
          groupId:focus?undefined:loaded.group,childGroupId:focus?undefined:report.kind+":"+r.id,value:Number(r.amount),label:rowLabel(r),
          share:denom>0&&Number(r.amount)>=0?ratio(r.amount):undefined}));
        const format=(v:number)=>amount(String(v),total.currency);
        const summary=(plots?:React.ReactNode)=><>
          <div className={focus?"pp-flow":"sp-summary"}>
          <div className="sp-order-total">
          <button disabled={loading} className="sp-orders" title={t("poBook")} aria-label={t("poBook")} onClick={()=>explore({
                basis,plant,focus:target,withoutItem:slice.withoutItem,family,category:slice.category??scopeCategory,sub:slice.sub,treeParent:slice.treeParent,label:[branch?.name,...steps.map(s=>s.label)].filter(Boolean).join(" \u203a "),
                currency:!qty&&(basis==="native"||selected?.fallback)?selected?.currency:undefined
          })}><ClipboardList size={17}/></button>
          <div className="pp-total">
          <small>{t(abc&&byQty?"field_qty":"abcSpend")} · {loaded.period??t("allPeriods")}{chosen&&" · "+chosen.name}</small>
          <button className="sum-button" title={t("flipShare")} onClick={()=>toggle(!percent)}>
            <AnimatedNumber position={amountPosition} value={Number(total.amount)} format={v=>amount(String(v),total.currency)}/><span className="pp-unit">{percent?total.currency:"%"}</span>
          </button>
          <small><AnimatedNumber position={ordersPosition} value={total.orders} format={n=>t("historyOrders",{count:Math.round(n)})}/> · <AnimatedNumber position={linesPosition} value={total.lines} format={n=>t("historyLines",{count:Math.round(n)})}/></small>
          <div className="pp-counts">
            <span>{t("supplier")} <b><AnimatedNumber position={vendorPosition} value={total.vendors} format={n=>String(Math.round(n))}/></b></span><span>{t("item")} <b><AnimatedNumber position={itemPosition} value={total.items} format={n=>String(Math.round(n))}/></b></span>
            <span>{t("categories23")} <b><AnimatedNumber position={familyPosition} value={total.families} format={n=>String(Math.round(n))}/></b></span>
            <span>{t("plants")} <b><AnimatedNumber position={sitePosition} value={total.sites} format={n=>String(Math.round(n))}/></b></span>
          </div>
          </div></div>
          {focus?controls(plots):abc&&<div className="sp-axes">{axes}</div>}
          </div>
          {report.directOnly&&loaded.treeParent&&<div className="direct-hint"><small>{t("directOnlyHint")}</small>{mappingShortcut(loaded.treeParent)}
            {!!total.unlinked&&<button type="button" className="pp-inspect" onClick={()=>go([...steps,{label:t("spByLine"),startClassifying:true,slice:{sub:loaded.treeParent,withoutItem:true}}])}>{t("spByLine")} · {total.unlinked}</button>}</div>}
          {!focus&&warning&&<small className="sp-warning" role="status">{note}</small>}
        </>;
        return <section key={total.currency} className="spend-slice">
          {loaded.details||abc&&parts.length<2?<>{frame?.(null)}{summary()}</>:abc?
            <Pareto loading={loading&&!focus} shortcut={rowShortcut} frame={frame} quantity={byQty} key={loaded.body} split={!showABC} parts={plotted} format={format} visit={visit}>
              {summary()}
            </Pareto>:
            <SpendFlow siteMap={report.kind==="plants"&&!timeline&&!focus?{
              active:siteMaps[siteTab],
              show:active=>setSiteMaps(previous=>({...previous,[siteTab]:active})),
              content:<PlantMap sites={parts.map((p,index)=>({...report.locations.find(l=>l.id===p.id),
                name:rowLabel(p),amount:Number(p.amount),label:format(Number(p.amount)),index}))} visit={visit}/>
            }:undefined} splitLabel={t(timeLabels[timeBy])} categories={categoryPlots} key={total.currency+(loaded.target?.kind==="item"?loaded.body:timeline+":"+timeBy)} timeStyle={timeStyle} timeline={loaded.portfolio?timeline:undefined} transition={commit=>commit()} frame={frame} summary={summary} history={loaded.portfolio||loaded.target?.kind==="item"&&report.kind!=="plants"?report.history:[]} currency={total.currency}
            distribution={{rows:plotted,format,visit,preferred:views[viewKey]??(inCategory?"bars":undefined),
              choose:mode=>setViews(v=>({...v,[viewKey]:mode})),items:report.kind==="item",
              title,
              single:parts.length===1&&report.kind==="sub"}}/>}
          {loading&&!focus&&(!abc||parts.length<2)?<Loading shape="review"/>:<>
          {details&&slice.category!=="none"&&!slice.withoutItem&&!focus&&<button className="pp-inspect" onClick={()=>go(steps.slice(0,-1))}>{t("spReturn")}</button>}
          {details&&(!focus||slice.withoutItem)&&!qty&&<SpendDetails back={()=>go(steps.slice(0,-1))} vendor={(code,archived)=>jump({kind:"supplier",code},archived)} key={body+total.currency} organization={organization} expectedUser={expectedUser}
            slice={{...slice,family,scopeCategory,basis,focus:target}} iso={total.currency} currency={currency} nodes={nodes}
            startClassifying={last?.startClassifying} classify={slice.category==="none"||!!slice.withoutItem} jump={code=>jump({kind:"item",code})} refresh={refreshWorkspace??(()=>go(steps))}/>}
          {abc&&!showABC&&<small>{t(enough?"spOnly":"abcNone")}</small>}
          {!details&&!showABC && slice.category!=="none" && <strong>{title}</strong>}
          {!details&&!showABC && slice.category!=="none" && <div className="share-list" key={JSON.stringify(slice)}>
            {parts.map((r,i)=>{
              const label = rowLabel(r);
              return <div key={r.id}>
                <i style={{background:plotted[i].color??colors[i%colors.length]}}/>
                <button disabled={busy || (r.id==="none" && report.kind==="supplier")}
                  title={r.id===loaded.treeParent?t("directHelp"):undefined} onClick={()=>visit(i)}>{label}</button>
                {rowShortcut(i)}
                <button title={t("flipShare")} onClick={()=>toggle(!percent)}>
                  {percent ? denom ? ratio(r.amount).toLocaleString(locale,{maximumFractionDigits:2})+" %" : "—" :
                    amount(r.amount,r.currency)}
                </button>
              </div>;
            })}
          </div>}
          </>}
        </section>;
      })}

    </>}
    {focus&&(!selected||failed)&&controls()}
    {!loading&&!bySite&&home&&!branch&&report&&!abc&&!details&&children}
    </>}
    </div>
  </section>;
}
