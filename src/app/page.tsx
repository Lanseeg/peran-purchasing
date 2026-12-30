"use client";
import {Loading} from "./Loading";
import type {OrderContext} from "./OrderBook";
import {WindowTask,minimizeWindow} from "./WindowTask";
import {BlankTemplates} from "./BlankTemplates";
import {ErpGlossary} from "./ErpGlossary";
import {Budget} from "./SpendDetails";
import { useState, useEffect, useRef } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { i18n, languages } from "./i18n";
import {
  Settings,
  MapPin, CalendarDays, LoaderCircle, Power, RefreshCw, TriangleAlert, Star,
  CircleHelp,
  Sun,
  Moon,
  UploadCloud,
  Wrench,
  X,
  Copy,
  Minus,
  Maximize2,
  Minimize2,
  Grip,
  ArrowRight,
  Download,
  Languages,
} from "lucide-react";
import { Shortcuts } from "./Shortcuts";
import { DeskTools, StarButton } from "./DeskTools";
import type { Focus } from "../db/purchasing";
import { Workspace } from "./Workspace";
import { AddFavorite, Display } from "./Personal";
import {siteStorage,readSites,windowSite,activeSites,pruneSites} from "./session-site";
import {periodStorage,readPeriods,windowYear} from "./session-year";
import { AuthLoader, AuthPanel, useAccount } from "./AuthPanel";
import { useDemoSource } from "./DemoSource";
import { demo, total, type Data } from "./spend";
import { ProfileLibrary } from "./ProfileLibrary";
import type { Profile } from "../imports/models.ts";
import { ingest, sample } from "./import";
import { CatalogProvider } from "./Families";
import { modules, type Module } from "./registry";
import { LocalFavorites, useMoney } from "./analytics";
import { useDesktop,windowModule,type WindowId } from "./useDesktop";
type Dataset = { data: Data; name: string };
export default function Page() {
  return (
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  );
}
function WindowSlot({children}:{children:(bar:HTMLDivElement|null,bind:(node:HTMLDivElement|null)=>void,trail:HTMLDivElement|null,bindTrail:(node:HTMLDivElement|null)=>void)=>React.ReactNode}){
  const [bar,bind]=useState<HTMLDivElement|null>(null);
  const [trail,bindTrail]=useState<HTMLDivElement|null>(null);
  return children(bar,bind,trail,bindTrail);
}
function App() {
  const session = useAccount();
  const { account: identity, busy: authBusy, selected } = session;
  const canCreate = selected && ["admin","buyer"].includes(selected.role) &&
    selected.id !== "dd08d32b-78fb-4666-a68d-5b63a633c701";
  const base = useDemoSource();
  const database = base !== demo;
  const { t } = useTranslation(),
    money = useMoney();
  const workspace = session.workspace;
  const [light, L] = useState(false),
    [demoOpen, A] = useState(false),
    [popup, D] = useState(""),
    [drag, G] = useState(false);
  const [mappingRequest,requestMapping]=useState<{node:string}>();
  const [links, setLinks] = useState<Partial<Record<WindowId, { name: string; id: number; archived?:boolean }>>>({});
  const active = (demoOpen && !identity) || Boolean(workspace);
  const desk = useDesktop(active);
  const [sets, S] = useState<Dataset[]>([]),
    [index, I] = useState(0),
    [year, Y] = useState(""),
    [pending, B] = useState<Dataset>(),
    [error, E] = useState("");
  // Only an explicit desktop shortcut calls attention to a window.
  const [cue,signal] = useState<{key:WindowId;id:number}>();
  const [periods,setPeriods]=useState(readPeriods);
  const [windowSites,setWindowSites]=useState(readSites);
  function rememberSite(key:string,id?:string){
    const next={...windowSites};
    if(id)next[key]=id;
    else delete next[key];
    saveSites(next);
  }
  function saveSites(next:typeof windowSites){
    setWindowSites(next);
    try{sessionStorage.setItem(siteStorage,JSON.stringify(next));}catch{}
  }
  const currentYear=new Date().getFullYear();
  const periodScope=identity?.id+":"+workspace?.id+":";
  const sites=activeSites(workspace?.plants??[]);
  useEffect(()=>{
    if(!workspace?.plants||!identity)return;
    const next=pruneSites(windowSites,periodScope,activeSites(workspace.plants));
    if(next!==windowSites)saveSites(next);
  },[workspace,identity,periodScope,windowSites]);
  function rememberYear(key:string,year?:number){
    const next={...periods,[key]:year??null};
    setPeriods(next);
    try{sessionStorage.setItem(periodStorage,JSON.stringify(next));}catch{}
  }
  const lastUser=useRef<string|undefined>(undefined);
  useEffect(()=>{
    if(lastUser.current&&!identity){
      setPeriods({});setWindowSites({});
      try{sessionStorage.removeItem(siteStorage);}catch{}
      try{sessionStorage.removeItem(periodStorage);}catch{}
    }
    lastUser.current=identity?.id;
  },[identity?.id]);
  const [lineContext,analyse]=useState<{id?:string;launch:number}>({launch:0});
  const [orderContext,orders]=useState<OrderContext>({});
  const directorySequence=useRef({supplier:1,item:1,spend:1});
  const [taskbar,setTaskbar]=useState<HTMLDivElement|null>(null);
  const [layer,setLayer]=useState<HTMLDivElement|null>(null);
  const [windows, W] = useState<WindowId[]>([]),
    [mini, M] = useState<WindowId[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null),
    sequence = useRef(0);
  const data = sets[index - 1]?.data ?? base,
    filtered = year ? data.filter((row) => String(row.year) === year) : data;
  const prefs = selected?.preferences;
  useEffect(() => {
    if (database) { reset(0); A(true); }
  }, [database]);
  useEffect(() => {
    let light = false, lang = "fr";
    try {
      light = localStorage.getItem("pp.light") === "true";
      const local = localStorage.getItem("pp.lang");
      if (local && Object.hasOwn(languages, local)) lang = local;
    } catch {}
    L(prefs?.theme ? prefs.theme === "light" : light);
    const chosen = prefs?.language ?? lang;
    void i18n.changeLanguage(chosen);
    document.documentElement.lang = chosen;
  }, [identity?.id, selected?.id, prefs?.theme, prefs?.language, session.saved]);
  function language(lang: string) {
    void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    if (identity) return;
    try {
      localStorage.setItem("pp.lang", lang);
    } catch {}
  }
  function theme() {
    L(!light);
    if (identity) return;
    try {
      localStorage.setItem("pp.light", String(!light));
    } catch {}
  }
  useEffect(() => {
    if (popup) dialog.current?.showModal();
    else dialog.current?.close();
  }, [popup]);
  const [batchKey,restart]=useState(0);
  const [upload,setUpload] = useState<File>();
  const [profiles,saveProfiles] = useState<Profile[]>([]);
  const storage="pp.shortcuts.v1."+(identity?.id??"guest")+"."+(workspace?.id??"demo");
  const [revision,reflow]=useState(0);
  const [deskOwner, setDeskOwner]=useState("");
  function resetApps(){
    try {localStorage.removeItem(storage);}catch{}
    reflow(v=>v+1);
  }
  useEffect(()=>{
    saveProfiles([]);setUpload(undefined);setDeskOwner(storage);
    if(identity || workspace){
      A(false); S([]); reset(0); W([]); cancel();
    }
  },[workspace?.id,identity?.id]);
  useEffect(()=>{
    if(!identity && (popup==="settings" || popup==="exit")) cancel();
  },[identity?.id]);

  const pressedOutside = useRef(false);
  function outside(e:React.MouseEvent<HTMLDialogElement>){
    const rect=e.currentTarget.getBoundingClientRect();
    return e.target===e.currentTarget && (e.clientX<rect.left || e.clientX>rect.right ||
      e.clientY<rect.top || e.clientY>rect.bottom);
  }
  function cancel() {
    pressedOutside.current=false;
    setUpload(undefined);
    sequence.current++;
    D("");
    B(undefined);
    E("");
  }
  function reset(i: number) {
    setLinks({});requestMapping(undefined);orders({});analyse({launch:0});
    I(i);
    Y("");
    W(["spend", "supplier"]);
    M([]);
  }
  function start() {
    reset(0);
    cancel();
    A(true);
  }
  function imports() {
    restart(i=>i+1);setUpload(undefined);D("erpDesk");
  }
  function load(f?: File) {
    if (!active || !f) return;
    restart(i=>i+1);setUpload(f);D("erpDesk");
  }
  async function legacy(f:File) {
    setUpload(undefined);
    if (!f || !active) return;
    if (sets.length >= 5) {
      E("max");
      D("tools");
      return;
    }
    const ticket = ++sequence.current;
    D("busy");
    E("");
    try {
      const rows = await ingest(f);
      if (ticket !== sequence.current) return;
      B({ name: f.name, data: rows });
      D("preview");
    } catch (e) {
      if (ticket !== sequence.current) return;
      const m = e instanceof Error ? e.message : "";
      E(["headers", "size"].includes(m) || /^\d+$/.test(m) ? m : "error");
      D("tools");
    }
  }
  async function jump(entry:Focus,archived=false) {
    if (!workspace || authBusy) return;
    const {kind,code} = entry;
    if(kind==="item"){
      const source=windows.find(id=>windowModule(id)==="item");
      const id=source?duplicateDirectory(source,"item"):"item";
      setLinks(old=>({...old,[id]:{name:code,archived,id:(old[id]?.id??0)+1}}));
      cancel();
      if(!source)open(id);
      return;
    }
    setLinks(old=>({...old,supplier:{name:code,archived,id:(old.supplier?.id??0)+1}}));
    cancel();open("supplier");
  }
  async function list(sub:string) {
    if (!workspace || authBusy) return;
    const error = await session.request("workspace",undefined,undefined,undefined,{query:"",scope:sub,page:1});
    if (!error) visit("item","");
  }
  function duplicateDirectory(source:WindowId,kind:"item"|"supplier"|"spend"){
    const copy:WindowId=`${kind}:${++directorySequence.current[kind]}`;
    rememberSite(periodScope+copy,windowSites[periodScope+source]);
    rememberYear(periodScope+copy,windowYear(periods,periodScope+source,currentYear));
    desk.compare(source,copy);
    W(old=>[copy,...old]);
    if(!desk.floating)desk.main.current?.scrollTo(0,0);
    return copy;
  }
  function windowTitle(id:WindowId){
    const module=windowModule(id);
    return t(module)+(id!==module?" "+id.split(":")[1]:"");
  }
  function open(key: WindowId) {
    signal(previous => ({key,id:(previous?.id ?? 0)+1}));
    desk.focus(key);
    M(mini.filter((x) => x !== key));
    W([key, ...windows.filter((x) => x !== key)]);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function visit(kind: "item" | "supplier", name: string) {
    setLinks(old => ({ ...old, [kind]: { name, id: (old[kind]?.id ?? 0) + 1 } }));
    open(kind);
    requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>(`main article[data-window="${kind}"]`);
      panel?.querySelector(".content")?.scrollTo(0, 0);
      panel?.querySelector<HTMLElement>(".summary h3")?.focus({ preventScroll: true });
    });
  }
  const languageSelect = (
    <label className="lang">
      <Languages size={18} />
      <select name="language"
        aria-label={t("language")}
        value={i18n.language}
        onChange={(e) => language(e.target.value)}
      >
        {Object.keys(languages).map((x) => (
          <option key={x} value={x}>
            {x.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
  const arrangeButton=<button className="primary pp-arrange" onClick={()=>{
    resetApps();
    desk.reset();orders({});analyse({launch:0});
    W(["spend","supplier"]);
    M([]);
    cancel();
  }}>{t("arrange")}</button>;
  return (
    <Display.Provider value={{light, animations:prefs?.animations ?? true, chart:prefs?.chart ?? "percent"}}>
    <DeskTools.Provider value={{taskbar,layer,mappingRequest,openMappings:node=>{requestMapping({node});open("families");},classifyPending:()=>{
        setLinks(old=>({...old,spend:{name:"none",id:(old.spend?.id??0)+1}}));
        open("spend");
      },analyse:node=>{analyse(old=>({id:node?.id,launch:old.launch+1}));open("lineAnalysis");},explore:context=>{orders(previous=>({...context,launch:(previous.launch??0)+1}));open("orders");},warn:session.warn,update:workspace ?? undefined,organization:workspace?.id ?? "",expectedUser:identity?.id ?? "",
      refreshWorkspace:()=>void session.request("workspace"),imports:canCreate ? imports : undefined,busy:authBusy,favorites:selected?.favorites ?? [],currency:prefs?.currency ?? "EUR",jump,list,
      star:(entry,star)=>void session.request("personal",undefined,{...entry,star})}}>
    <div aria-busy={authBusy} data-motion={prefs?.animations!==false}
      className={"shell " + (light ? "light " : "") + (drag ? "drag" : "")}
      onDragOver={(e) => {
        if(!e.dataTransfer.types.includes("Files"))return;
        e.preventDefault();
        if (active && !popup) G(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) G(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        G(false);
        if(!e.dataTransfer.files.length)return;
        if (active && (!popup || popup==="erpDesk")) {
          if (e.dataTransfer.files.length === 1) load(e.dataTransfer.files[0]);
          else {
            E("format");
            D("tools");
          }
        }
      }}
    >
      <header>
        <b className="brand">
          PERAN <span>PURCHASING</span>
        </b>
        {workspace && identity && <div className="workspace-name">
          {identity.organizations.length>1 ?
            <select name="organization" aria-label={t("organization")} value={workspace.id} disabled={authBusy}
              onChange={e=>void session.switchOrg(e.target.value)}>
              {identity.organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </select> : <strong>{selected?.name}</strong>}
        </div>}
        {(workspace || session.unavailable) && <button className="sync-data"
          disabled={authBusy} title={t(session.unavailable?"deskUnavailable":"refreshData")}
          aria-label={t(session.unavailable?"deskUnavailable":"refreshData")}
          onClick={()=>void session.request(workspace?"workspace":"check")}>
          {session.unavailable ? <TriangleAlert className="sync-warning"/> : <RefreshCw size={20}/>}
        </button>}
        {active && <button className="header-star" title={t("favorites")} aria-label={t("favorites")}
          onClick={()=>D("favorites")}><Star size={22} fill={selected?.favorites.length?"currentColor":"none"}/></button>}
        {!workspace && active && (
          <>
            <small className="badge">{index ? t("localFile") : database ? "PostgreSQL" : t("demo")}</small>
            <select name="demo-source"
              className="source"
              aria-label={t("source")}
              onChange={(e) => reset(+e.target.value)}
              value={index}
            >
              <option value={0}>{database ? "Hermin Co. · PostgreSQL" : t("reset")}</option>
              {sets.map(({ name }, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} · {name}
                </option>
              ))}
            </select>
          </>
        )}
        {!identity && languageSelect}
        <button title={t("help")} onClick={() => D("help")}>
          <CircleHelp />
        </button>
        <button title={t(identity?"deskSettings":"settings")} onClick={() => D("settings")}>
          <Settings />
        </button>
        {workspace ? <button title={t("logout")} disabled={authBusy} onClick={()=>void session.request("logout")}><Power/></button> : active && (
          <button title={t("exit")} onClick={() => D("exit")}>
            <Power />
          </button>
        )}
      </header>
      {workspace && !popup && session.issue==="logoutError" &&
        <p role="alert" className="logout-error">{t("logoutError")}</p>}
      {!active ? (
        <section className="welcome">
          <div className="login">
            <h1>{selected?.name ?? t("title")}</h1>
            {selected && <p className="account-role">{t("role_" + selected.role)}</p>}
            {selected && (
              <button className="tour open-workspace" disabled={authBusy}
                onClick={() => { reset(0); void session.request("workspace"); }}>
                {t("openWorkspace")} <ArrowRight />
              </button>
            )}
            {!identity && <button className="tour" onClick={start}>
              {!selected && <small>{t(identity ? "demo" : "no")}</small>}
              {t("tour")} <ArrowRight />
            </button>}
            {identity && !selected && !session.issue && <p>{t("noOrganization")}</p>}
            <div className="pair">
              {identity
                ? <button disabled={authBusy} onClick={() => D("settings")}>{t("deskSettings")}</button>
                : <button onClick={() => D("register")}>{t("register")}</button>}
              {identity
                ? <button disabled={authBusy} onClick={async () => {
                    await session.request("logout");
                  }}>{t("logout")}</button>
                : <button disabled={authBusy} onClick={() => D("sign")}>{t("sign")}</button>}
            </div>
            {authBusy && !popup && <AuthLoader/>}
            {session.issue && !popup && <p role="alert">{t(session.issue)}</p>}
            {session.issue==="authNetwork" && !popup && !authBusy &&
              <button onClick={()=>void session.request("check")}>{t("authRetry")}</button>}
          </div>
        </section>
      ) : (
        <>
          <Shortcuts workspace={!!workspace} key={storage+"."+revision} storage={storage} floating={desk.floating}
            opened={windows.filter(k=>!mini.includes(k)).map(windowModule)} open={open}
            reset={resetApps} favorites={()=>D("favorites")}/>
          <CatalogProvider>
          <main ref={desk.main} className={desk.floating ? "floating" : ""}>
            {(workspace && deskOwner!==storage ? [] : windows)
              .map((id) => {
                const k=windowModule(id);
                const { Panel, Icon } = modules[k];
                const target = links[id];
                const win = desk.frame(id);
                const periodKey=periodScope+id;
                const plant=windowSite(sites,windowSites,periodKey);
                const siteName=(p:typeof sites[number])=>[p.code,p.name!==p.code?p.name:""].filter(Boolean).join(" · ");
                const calendar=["spend","families","lineAnalysis","supplier","item","orders","procurement"].includes(k);
                const period=windowYear(periods,periodKey,currentYear);
                const toggleLabel = t(win.maximized ? "restore" : "maximize");
                return (
                  <WindowSlot key={id}>{(supplierBar,setSupplierBar,trail,bindTrail)=><article
                    data-window={id}
                    className={k}
                    hidden={mini.includes(id)}
                    style={win.style}
                    onPointerDown={() => desk.focus(id)}
                    onFocus={() => desk.focus(id)}
                  >
                    {cue?.key===id && prefs?.animations!==false && (
                      <span key={cue.id} aria-hidden="true" className="window-cue"
                        onAnimationEnd={()=>signal(current=>current===cue ? undefined : current)}/>
                    )}
                    <div
                      className="bar"
                      {...win.handle("move")}
                      tabIndex={desk.floating ? 0 : undefined}
                      aria-label={t("move")}
                      onDoubleClick={(e) => {
                        if (
                          desk.floating &&
                          !(e.target as Element).closest("button")
                        )
                          win.toggle();
                      }}
                    >
                      <Icon size={20} />
                      {workspace&&k==="spend"&&<span className="sp-progress" role="status" aria-label={t("poLoading")} title={t("poLoading")}>
                        <LoaderCircle aria-hidden size={18}/>
                      </span>}
                      <h2>{windowTitle(id)}</h2>
                      {workspace&&(k==="supplier"||k==="item"||k==="spend")&&<div className="supplier-actions">
                        <div className="supplier-portals" ref={setSupplierBar}/>
                        <button title={t(k==="spend"?"copySpend":k==="item"?"copyItem18":"duplicateSupplierWindow")} aria-label={t(k==="spend"?"copySpend":k==="item"?"copyItem18":"duplicateSupplierWindow")} onClick={()=>duplicateDirectory(id,k)}><Copy size={17}/></button>
                      </div>}
                      {workspace&&(k==="spend"||k==="supplier"||k==="item"||k==="families")&&<div ref={bindTrail} className="spend-trail"/>}
                      {(!workspace||(k!=="spend"&&k!=="lineAnalysis"))&&<small>{workspace ? t(k==="orders"?"poBook": k==="technical" && canCreate ? "techTitle" : k==="reviews" && canCreate ? "rating" : (k === "supplier" || k === "families" || k === "item") && canCreate ? "catalogLabel" : "readOnly") : year || t("all")}</small>}
                      {workspace&&(calendar||k==="reviews")&&sites.length>0&&
                        <label className="window-period window-site" title={t("plants")+" · "+(plant?siteName(plant):t("allPlants"))}
                          onPointerDown={e=>{e.stopPropagation();desk.focus(id);}} onDoubleClick={e=>e.stopPropagation()}>
                          <MapPin size={17}/>{plant&&<span>{plant.code}</span>}
                          <select name={"plant-"+id} aria-label={t("plants")} value={plant?.id??""}
                            onChange={e=>rememberSite(periodKey,e.target.value)}>
                            <option value="">{t("allPlants")}</option>
                            {sites.map(p=><option key={p.id} value={p.id}>{siteName(p)}</option>)}
                          </select>
                        </label>}
                      {workspace&&k==="reviews"&&<div className="review-year-slot" ref={setSupplierBar}/>}
                      {workspace&&calendar&&
                        <label className="window-period" title={t("year")+" · "+(period??t("allPeriods"))}
                          onPointerDown={e=>{e.stopPropagation();desk.focus(id);}} onDoubleClick={e=>e.stopPropagation()}>
                          <CalendarDays size={17}/>{period}
                          <select name={"year-"+id} aria-label={t("year")} value={period??""}
                            onChange={e=>{const y=Number(e.target.value)||undefined;rememberYear(periodKey,y);}}>
                            <option value="">{t("allPeriods")}</option>
                            {[...new Set([currentYear,...workspace.years,...(period?[period]:[])])].sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}
                          </select>
                        </label>}
                      {desk.floating && (
                        <button title={toggleLabel} onClick={win.toggle}>
                          {win.maximized ? <Minimize2 /> : <Maximize2 />}
                        </button>
                      )}
                      <button title={t("min")} onClick={e=>void minimizeWindow(e.currentTarget.closest("article"),prefs?.animations!==false,()=>M(old=>old.includes(id)?old:[...old,id]))}>
                        <Minus />
                      </button>
                      <button
                        title={t("close")}
                        onClick={() => {if(id==="families")requestMapping(undefined);if(id==="orders")orders({});if(id==="lineAnalysis")analyse({launch:0});if(k==="item"||k==="spend"||k==="supplier")setLinks(old=>{const next={...old};delete next[id];return next;});desk.forget(id);W(old=>old.filter(x=>x!==id));}}
                      >
                        <X />
                      </button>
                    </div>
                    <div className="content">
                      {workspace ? <DeskTools.Consumer>{tools=><DeskTools.Provider value={{...tools,plants:sites,plant:plant?.id,period,rememberYear:y=>rememberYear(periodKey,y),explore:ctx=>{
                        rememberYear(periodScope+"orders",period);
                        rememberSite(periodScope+"orders",ctx.plant??plant?.id);
                        tools.explore(ctx);
                      },analyse:node=>{
                        rememberSite(periodScope+"lineAnalysis",plant?.id);
                        rememberYear(periodScope+"lineAnalysis",period);tools.analyse(node);
                      },supplierBar,comparison:id!==k,trail,target:target?.name,targetArchived:target?.archived}}>
                      <Workspace key={workspace.id+"-"+target?.id} lineContext={lineContext} orderContext={orderContext} data={workspace} panel={k} open={open}
                        articles={{
                          expectedUser:identity?.id ?? "",
                          search:filter=>session.request("workspace",undefined,undefined,undefined,filter),
                          favorite:codes=>session.request("personal",undefined,{kind:"items",codes}),
                          save:canCreate ? input=>session.request("item",undefined,input) : undefined,
                        }}
                        classify={canCreate ? input=>session.request("segment",undefined,input) : undefined}
                        actions={{busy:authBusy,organization:workspace.id,expectedUser:identity?.id ?? "",
                          search:filter => session.request("workspace",undefined,undefined,filter),
                          edit:canCreate ? input=>session.request("editSupplier",undefined,input) : undefined}}
                        creation={canCreate && selected ? {
                          organization:selected.name, busy:authBusy,
                          submit:input => session.request("createSupplier",undefined,input),
                        } : undefined}/>
                      </DeskTools.Provider>}</DeskTools.Consumer> :
                      <Panel
                        key={index + "-" + (k === "spend" ? "" : year) + "-" + target?.id}
                        visit={visit}
                        target={target?.name}
                        data={data}
                        filtered={filtered}
                        year={year}
                        select={(value) => { setLinks({}); Y(value); }}
                      />}
                    </div>
                    {desk.floating && !win.maximized && (
                      <button
                        className="grip"
                        title={t("resize")}
                        {...win.handle("resize")}
                      >
                        <Grip size={16} />
                      </button>
                    )}
                  </article>}</WindowSlot>
                );
              })}
          </main>
          </CatalogProvider>
          <div className="people-layer" ref={setLayer}/>
          <footer>
            <div className="child-tasks" ref={setTaskbar}/>
            {deskOwner===storage && mini.map((k) => (
              <WindowTask key={k} Icon={modules[windowModule(k)].Icon} title={windowTitle(k)} restore={()=>open(k)}/>
            ))}
            {!workspace && <button title={t("tools")} onClick={()=>D("tools")}><Wrench/></button>}
            <button className="drop" onClick={imports}>
              <UploadCloud />{t("deskImport")} <small>CSV · XLSX</small>
            </button>
          </footer>
        </>
      )}
      <button className="switch" title={t("theme")} onClick={theme}>
        <Sun />
        <Moon />
      </button>
      <input name="import-file"
        hidden
        ref={file}
        type="file"
        accept=".csv,.xlsx"
        onChange={(e) => {
          load(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <dialog className={popup==="erpDesk"?"erp-dialog":popup==="help"?"pp-help-dialog":popup==="settings"&&identity?"pp-settings-dialog":""} ref={dialog}
        onPointerDown={e=>{pressedOutside.current=outside(e);}}
        onClick={e=>{
          const dismiss=pressedOutside.current && outside(e);
          pressedOutside.current=false;
          if(!dismiss || authBusy || e.currentTarget.querySelector(".add-by-code input:valid"))return;
          if(["favorites","help","register","exit"].includes(popup) ||
             (popup==="tools" && !pending) || (popup==="erpDesk" && !upload)) cancel();
        }}
        onCancel={e => authBusy ? e.preventDefault() : cancel()}>
        <button className="close" disabled={authBusy} title={t("close")} onClick={cancel}>
          <X />
        </button>
        <h2>{popup ? t(popup === "settings" && identity ? "deskSettings" : popup) : ""}</h2>
        {popup==="erpDesk" ? <ProfileLibrary key={batchKey} pick={()=>file.current?.click()}
          refresh={()=>{void session.request("workspace");}} organization={workspace?.id??""} user={identity?.id??""} file={upload} profiles={profiles}
          legacy={()=>{if(upload)void legacy(upload);}} save={p=>saveProfiles(old=>[p,...old.filter(q=>
            q.site!==p.site || q.source!==p.source || q.kind!==p.kind || q.variant!==p.variant)])}/> :
        popup==="favorites" && !workspace ? <LocalFavorites data={data} visit={(k,n)=>{cancel();Y("");visit(k,n);}}/> :
        popup==="favorites" && workspace ? <div className="desk-list">
          {!selected?.favorites.length && <p>{t("noFavorites")}</p>}
          {selected?.favorites.map(f=><div className="star-row" key={f.kind+f.code}>
            <StarButton {...f}/><button disabled={authBusy} onClick={()=>jump(f,f.archived)}>
              {t(f.kind)} · {f.code} · {f.name}{f.archived && " · "+t("archivedSup")}</button>
          </div>)}
          <AddFavorite busy={authBusy} save={change=>void session.request("personal",undefined,change)}/>
          {session.issue && <small role="alert">{t(session.issue)}</small>}
        </div> : popup==="busy" ? <Loading/> :
        popup === "settings" ? (
          <>
            {identity && <AuthPanel session={session} arrange={active && arrangeButton}>
              {workspace && <><small>{t("moneyHelp")}</small>
                <Budget target={prefs?.currency??"EUR"} key={workspace.id} organization={workspace.id} expectedUser={identity.id}
                  refresh={()=>void session.request("workspace")}/></>}
            </AuthPanel>}
            {!identity && active && arrangeButton}
            {!identity && <><p>{t("language")}</p>
            {languageSelect}
            <p>{t("theme")}</p>
            <button className="primary" onClick={theme}>
              {t(light ? "dark" : "light")}
            </button></>}
          </>
        ) : popup === "exit" && !workspace ? (
          <>
            <p>{t("local")}</p>
            <button
              className="primary"
              onClick={() => {
                cancel();
                S([]);
                reset(0);
                if (database) window.location.assign("/");
                else A(false);
              }}
            >
              {t("exit")}
            </button>
          </>
        ) : popup === "help" && workspace ? (
          <><ErpGlossary/><BlankTemplates/><p>{t("workspaceHelp")}</p></>
        ) : popup === "help" || popup === "tools" ? (
          <>
            {error && (
              <p role="alert">
                {/^\d+$/.test(error)
                  ? t("line") + " " + error
                  : t(error === "format" ? "error" : error)}
              </p>
            )}
            {popup === "help" && <><ErpGlossary/><BlankTemplates/><p>{t("how")}</p></>}
            <p>{t("info")}</p>
            <b>{t("columns")}</b>
            <p>{t("local")}</p>
            <a
              download="peran.csv"
              href={"data:text/csv;charset=utf-8," + encodeURIComponent(sample)}
            >
              <Download size={18} />
              {t("sample")}
            </a>
            <button
              className="primary"
              onClick={() => (active ? file.current?.click() : start())}
            >
              {t(active ? "load" : "tour")}
            </button>
          </>
        ) : popup === "preview" && pending ? (
          <>
            <p>{pending.name}</p>
            <h3>
              {pending.data.length} {t("rows")} · {money(total(pending.data))}
            </h3>
            {pending.data.slice(0, 3).map((r, i) => (
              <p key={i}>
                {r.year} · {r.supplier} · {r.item} · {money(r.cents)}
              </p>
            ))}
            <p>{t("local")}</p>
            <button
              className="primary"
              onClick={() => {
                if (workspace) { session.leave(); A(true); }
                S([...sets, pending]);
                reset(sets.length + 1);
                cancel();
              }}
            >
              {t(workspace?"localApply":"apply")}
            </button>{" "}
            <button onClick={cancel}>{t("cancel")}</button>
          </>
        ) : popup === "sign" && session.enabled ? (
          <AuthPanel session={session} />
        ) : popup === "sign" || popup === "register" ? (
          <>
            <p>{t("soon")}</p>
            <button className="primary" onClick={start}>
              {t("tour")}
            </button>
          </>
        ) : null}
      </dialog>
    </div>
    </DeskTools.Provider>
    </Display.Provider>
  );
}
