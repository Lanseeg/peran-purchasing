import {AnimatePresence,motion,useReducedMotion} from "framer-motion";
import {useContext} from "react";
import {Display} from "./Personal";
import {statusChoices} from "../imports/status-rules";
import {FieldPicker} from "./FieldPicker";
import {ImportStep} from "./ImportStep";
import {ChevronDown,List,Info,Coins,Package,Users} from "lucide-react";
import {AddressLookup} from "./AddressLookup";
import type {ImportSite} from "../imports/site";
import {Loading} from "./Loading";
import type {Draft} from "./BatchReview";
import {useEffect,useState,useRef} from "react";
import {useImportTranslation} from "./useImportTranslation";
import {singleBC,sageOrders,primaveraColumns,suggestMapping,mapped,splitReference,required,identify,reconcile,duplicates,type Kind,type Profile,type Mapping} from "../imports/models.ts";
import {interpretation,type Scan,type Layout} from "../imports/formats";
import type {Preview} from "../imports/reader.worker";

type Props={knownSources?:string[];sites:{code:string;name:string}[];file:File;profiles:Profile[];remote:boolean;writable:boolean;busy:boolean;archived:Profile[];save:(d:Draft)=>Promise<boolean>;legacy:()=>void};
export function ImportDesk(props:Props) {
  const {t}=useImportTranslation();
  const [step,go]=useState(0);
  const reader=useRef<Worker|null>(null);
  const [analysis,show]=useState<{token:string;result:Scan & {examples:string[][];siteCounts:[string,number][];statuses:string[]}}>();
  const [sheet,pick]=useState(1);
  const [header,row]=useState(1);
  const [data,set]=useState<Preview>();
  const [percent,progress]=useState<number>();
  const [error,fail]=useState("");
  useEffect(()=>{
    progress(undefined);
    const worker=new Worker(new URL("../imports/reader.worker.ts",import.meta.url),{type:"module"});
    worker.onerror=()=>fail("erpError");
    reader.current=worker;
    worker.onmessage=({data})=>{
      if(typeof data.percent==="number"){progress(data.percent);return;}
      if(data.draft){
        const {profile,rows}:Draft=data.draft;
        const pt=profile.kind==="orders"&&primaveraColumns(profile.headers);
        if(pt&&(profile.map[pt.number]!=="order"||rows.some(r=>!r.primaSeries))){
          fail("primaveraReload");return;
        }
        void props.save(data.draft);return;
      }
      if(data.error) fail(data.error);
      else if(data.token) show(data);
      else {row(data.header);set(data);}
    };
    worker.postMessage({file:props.file,sheet});
    return ()=>worker.terminate();
  },[props.file,sheet]);
  return <section className="import-desk">
    <strong>{props.file.name}</strong>
    <div className="review-steps">{["revSource","revMap","revSummary"].map((k,i)=>
      <span key={k} aria-current={step===i?"step":undefined}>{i+1} · {t(k)}</span>)}</div>

    {error ? <p role="alert">{t(error)}</p> : !data ? <Loading label={percent===undefined?t("busy"):t("sheetRead18")+" "+percent+" %"}/> : <>
      <MappingForm intro={<><p>{t(props.remote?"libInfo":"erpLocal")}</p><div className="model-grid">
        {data.sheets.length>0 && <label>{t("erpSheet")}<select value={sheet} onChange={e=>{
          show(undefined);set(undefined);row(1);pick(+e.target.value);
        }}>{data.sheets.map((s,i)=><option key={i} value={i+1}>{s}</option>)}</select></label>}
        <label>{t("erpHeader")}<select value={header} onChange={e=>row(+e.target.value)}>
          {data.rows.slice(0,Math.min(30,data.count-1)).map((r,i)=>
            <option key={i} value={i+1}>{i+1} · {r.slice(0,3).join(" / ").slice(0,50)}</option>)}
        </select></label>
      </div>
      <small>{data.encoding} · {t("erpDetected")} {data.header}</small>
</>} step={step} go={go} worker={reader.current!} analysis={analysis} {...props} key={sheet+"-"+header} data={data} header={header}/>
    </>}

  </section>;
}
const kinds=Object.keys(required) as Kind[];
const clean=(s:string)=>s.trim().toUpperCase();
function MappingForm({legacy,intro,knownSources,sites,profiles,save,header,data,worker,analysis,remote,writable,busy,archived,step,go}:Props & {intro:React.ReactNode;step:number;go:(i:number)=>void;data:Preview;header:number;worker:Worker;analysis?:{token:string;result:Scan & {examples:string[][];siteCounts:[string,number][];statuses:string[]}}}) {
  const {t,i18n}=useImportTranslation();
  const locale=i18n.language.startsWith("fr")?"fr-FR":"en-US";
  const day=new Intl.DateTimeFormat(locale,{dateStyle:"long",timeZone:"UTC"});
  function showReading(field:string,s:string|null){
    if(!s)return "—";
    if(field==="calendar")return day.format(new Date(s+"T00:00:00Z"));
    // Avoid rounding long amounts through Number().
    const match=/^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(s);
    if(!match)return s;
    const fr=locale==="fr-FR";
    return match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,fr?" ":",")+
      (match[3]?(fr?",":".")+match[3]:"");
  }
  const headers=data.rows[header-1];
  const reduced=useReducedMotion();
  const animate=useContext(Display).animations&&!reduced;
  const [flags,editFlags]=useState(false);
  const [picking,pickField]=useState<number>();
  const [initial]=useState(()=>suggestMapping(headers,data.rows.slice(header)));
  const [map,assign]=useState<Mapping[]>(initial);
  const [model,select]=useState(-1);
  const primavera=primaveraColumns(headers);
  const sage=sageOrders(headers);
  const suggestedSource=sage?"SAGE100:US":primavera?"PRIMAVERA:PT":"";
  const sap=!primavera&&initial.includes("docType") && initial.includes("order") && initial.includes("amount");
  const defaultVariant=sage?"Sage 100 PO":primavera?"Primavera ECF":sap?"ME80FN":"";
  const autoSite=identify(headers)==="orders"&&initial.includes("site")?"*":"";
  const [source,erp]=useState(""),[site,plant]=useState(autoSite),[variant,name]=useState(defaultVariant);
  const [newSite,setNewSite]=useState<ImportSite>({name:"",address:"",postcode:"",city:"",country:"",latitude:null,longitude:null});
  const newDestination=remote&&clean(site)!=="*"&&!sites.some(s=>s.code===clean(site));
  const [creating,createSource]=useState(false);
  const sources=[...new Set([...(knownSources??[]),...profiles.map(p=>p.source),...archived.map(p=>p.source)].map(clean).filter(Boolean))].sort();
  const [kind,report]=useState<Kind|"">(()=>identify(headers));
  const [itemScope,item]=useState(""),[vendorScope,vendor]=useState("");
  const [formats,setFormats]=useState<Layout>({decimal:"",calendar:""});
  const swap=!!formats.yearDayFirst;
  const token=JSON.stringify([header,map,swap]);
  useEffect(()=>{worker.postMessage({header,map,token,swap});},[worker,header,map,token,swap]);
  const result=analysis?.token===token?analysis.result:undefined;
  const checks=([
    ["decimal",result?.numbers,"comma","dot"],
    ["calendar",result?.dates,"dmy","mdy"],
  ] as const).map(([field,g,a,b])=>{
    const mode=g?interpretation(g):"same";
    const auto=mode==="first"?a:mode==="second"?b:"";
    const neutral=mode==="native"||mode==="same";
    const value=formats[field] || auto;
    const bad=value===a?g?.badA:value===b?g?.badB:null;
    const blocked=mode==="conflict" || !!bad || (mode==="choose"&&!value);
    const label=(v:string)=>t(v==="comma"?"readComma":v==="dot"?"readDot":"fmt_"+v);
    const status=neutral?t(mode==="native"?"readNative":"readSame"):
      mode==="conflict"?t("readConflict"):!value?t("readBoth"):
      t(formats[field]?"readManual":"readAuto")+" · "+label(value);
    return {field,g,a,b,value,bad,blocked,mode,neutral,status,label};
  });
  const hasFormats=checks.some(c=>c.g?.count);
  const [only,filter]=useState(false);
  const [saved,done]=useState(false);
  const current=profiles[model];
  const diff=reconcile(headers,current);
  const must:Mapping[]=kind==="orders"?["order","line","qty","unit","amount","date","vendor","currency",...(site.trim()==="*"?["site" as const]:[])]:kind?required[kind]:[];
  if(kind==="orders"){
    if(map.includes("price"))must.push("per");
    if(map.includes("per"))must.push("price");
    for(const flag of ["deleted","returned"] as const)if(initial.includes(flag))must.push(flag);
  }
  const single=kind==="orders"&&singleBC(headers)&&!map.includes("line");
  if(single)must.splice(must.indexOf("line"),1);
  const fixed=kind==="orders"&&!map.includes("currency");
  const currency=fixed?formats.currency??"":"";
  const missing=must.filter(k=>!mapped(map,k)&&!(k==="currency"&&/^[A-Z]{3}$/.test(currency)));
  const statuses=kind==="orders"&&map.includes("deleted")?statusChoices(result?.statuses??[],formats.statuses):[];
  const invalidFlags=statuses.length>100||kind==="orders" && initial.some((v,i)=>(v==="deleted"||v==="returned")&&map[i]!==v);
  const clash=profiles.some((p,i)=>i!==model && p.source===clean(source) && p.site===clean(site)
    && p.kind===kind && clean(p.variant)===clean(variant));
  const retired=archived.some(p=>p.source===clean(source)&&p.site===clean(site)&&p.kind===kind&&clean(p.variant)===clean(variant));
  const sourceReady=kind&&clean(source)&&clean(site)&&variant.trim()&&!clash&&!retired&&!diff.ambiguous;
  const needs=map.map((v,i)=>!v || map.some((k,j)=>i!==j && duplicates([v,k])));
  const count=needs.filter(Boolean).length;
  const scopeLabel=(scope:string)=>scope==="erp"?"erpCommon":scope==="shared"?"erpShared":"erpSpecific";
  const scopeMissing=(mapped(map,"item")&&!itemScope)||(mapped(map,"vendor")&&!vendorScope);
  const counts=result?.siteCounts??[];
  const plants=counts.map(([code])=>code);
  const mismatch=site.trim()==="*"?kind!=="orders":plants.some(code=>code!==clean(site));
  const suggestedSite=plants.length===1?plants[0]:plants.length>1&&kind==="orders"?"*":"";
  const noSite=kind==="orders"&&!map.includes("site");
  const exampleSite=sage?"US-01":primavera?"PT-01":"SITE-01";
  const canSuggest=![...sites,...profiles.map(p=>({code:p.site})),...archived.map(p=>({code:p.site}))].some(s=>clean(s.code)===exampleSite);
  const wrongNumber=kind==="orders"&&primavera&&map[primavera.number]!=="order";
  const valid=!wrongNumber&&!mismatch && sourceReady && !invalidFlags && result && !checks.some(c=>c.blocked) && !missing.length && !duplicates(map) && !count && !scopeMissing;
  function choose(i:number) {
    const p=profiles[i];
    setFormats(p?.formats??{decimal:"",calendar:""});
    filter(false);select(i);assign(p?reconcile(headers,p).map:initial);
    createSource(false);erp(p?.source??"");plant(p?.site??autoSite);name(p?.variant??defaultVariant);report(p?.kind??identify(headers));
    item(p?.itemScope??"");vendor(p?.vendorScope??"");
  }
  const siteHelp=<>
    {wrongNumber&&<strong role="alert">{t("primaveraMapping")}</strong>}
    {primavera&&kind==="orders"&&map[primavera.number]==="order"&&<small>{t("primaveraOrder")}</small>}
    {!!plants.length&&<small>{t("plantFound")} · {counts.slice(0,20).map(([code,n])=>code+" ("+n.toLocaleString(locale)+")").join(", ")}{plants.length>20?" …":""}</small>}
    {kind==="orders"&&site==="*"&&<small>{t("plantHint")}</small>}
    {mismatch&&site.trim()&&<aside role="alert">
      {t(site.trim()==="*"?"starOrders":"siteDiff")} {current&&t("copyPlant")}
      {!current&&suggestedSite&&<button type="button" onClick={()=>plant(suggestedSite)}>{t("usePlant")} {suggestedSite}</button>}
    </aside>}
  </>;
  if (saved) return <p role="status">{t("erpSaved")}</p>;
  return <ImportStep stage={step}>
    {step===0 && <>
    {intro}
    <label>{t("erpModel")}<select className="choose-model" value={model} onChange={e=>choose(+e.target.value)}>
      <option value={-1}>{t("erpNew")}</option>
      {profiles.map((p,i)=><option key={i} value={i}>
        {reconcile(headers,p).exact?"✓ ":""}{p.site} · {p.source} · {t("doc_"+p.kind)} · {p.variant} v{p.version}
      </option>)}
    </select></label>
    {model===-1 && profiles.some(p=>reconcile(headers,p).exact) && <small>{t("erpFound")}</small>}
    {current && <button className="review-alt" onClick={()=>{select(-1);plant(kind==="orders"&&map.includes("site")?"*":"");name("");}}>{t("libCopy")}</button>}
    {current && <aside>
      {diff.exact?t("erpSame"):t("erpDrift")}
      {current.header!==header && <p>{t("erpHeader")} · {current.header} → {header}</p>}
      {!!diff.added.length && <p>+ {diff.added.join(", ")}</p>}
      {!!diff.removed.length && <p>− {diff.removed.join(", ")}</p>}
    </aside>}
    <div className="model-grid">
      <label>{t("erpDoc")}<select disabled={!!current} value={kind} onChange={e=>{const next=e.target.value as Kind;report(next);if(next==="orders"&&!site&&map.includes("site"))plant("*");else if(next!=="orders"&&site==="*")plant("");}}>
        <option value="">—</option>{kinds.map(k=><option key={k} value={k}>{t(k==="suppliers"?"sapMaster":"doc_"+k)}</option>)}
      </select></label>
      {remote&&<label>{t("plantChoice")}<select disabled={!!current} value={site==="*"||sites.some(s=>s.code===site)?site:""}
        onChange={e=>plant(e.target.value)}>
        <option value="">{t("plantNew")}</option>
        {kind==="orders"&&<option value="*">{t("plantAuto")}</option>}
        {sites.map(s=><option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
      </select>{site!=="*"&&<small>{t(noSite?"noSiteColumn":"plantHint")}</small>}</label>}
      {(!remote||site!=="*")&&<label>{t(noSite?"internalSite":"erpSite")}<input name="destinationSite" disabled={!!current} value={site} placeholder={noSite?exampleSite:plants[0]||"B2"} maxLength={60} onChange={e=>plant(e.target.value)}/>
        {noSite&&!current&&!site&&canSuggest&&<button type="button" onClick={()=>plant(exampleSite)}>{t("usePlant")} {exampleSite}</button>}
      </label>}
    </div>
    {newDestination&&<fieldset className="import-site">
      <legend>{t("plantNew")} · {clean(site)}</legend>
      <label>{t("plantName")}<input name="importSiteName" maxLength={120} placeholder={clean(site)}
        value={newSite.name} onChange={e=>setNewSite({...newSite,name:e.target.value})}/></label>
      <small>{t("importMapHint")}</small>
      <AddressLookup onSelect={location=>setNewSite(previous=>({...previous,...location}))}/>
      <div className="model-grid">
        {(["address","postcode","city","country"] as const).map(field=><label key={field}>{t("plant_"+field)}
          <input name={"importSite_"+field} maxLength={180} value={newSite[field]}
            onChange={e=>setNewSite({...newSite,[field]:e.target.value,latitude:null,longitude:null})}/>
        </label>)}
      </div>
      {newSite.latitude!==null&&<small role="status">✓ {t("plantMap")}</small>}
    </fieldset>}
    <div className="model-grid import-identity">
      <label>{t("erpSource")}
        {creating||!sources.length?<span className="erp-source-entry">
          <input autoFocus={creating} disabled={!!current} value={source} placeholder={suggestedSource||"SAP:100 / SAGE:01"} maxLength={80} onChange={e=>erp(e.target.value)}/>
          {!!sources.length&&<button type="button" title={t("chooseSource")} aria-label={t("chooseSource")}
            onClick={()=>{createSource(false);erp("");}}><List size={17}/></button>}
        </span>:<select disabled={!!current} value={source} onChange={e=>{
          const fresh=e.target.value==="__new__";
          createSource(fresh);erp(fresh?"":e.target.value);
        }}>
          <option value="" disabled>{t("chooseSource")}</option>
          <option value="__new__">＋ {t("createSource")}</option>
          {sources.map(code=><option key={code} value={code}>{code}</option>)}
        </select>}
      </label>
      <label>{t("erpVariant")}<input disabled={!!current} placeholder={defaultVariant||t("erpVariant")} value={variant} maxLength={80} onChange={e=>name(e.target.value)}/></label>
    </div>
    {suggestedSource&&!current&&!source&&<button type="button" onClick={()=>{createSource(!sources.includes(suggestedSource));erp(suggestedSource);}}>{t("erpSource")} · {suggestedSource}</button>}
    <small>{t("sourceFamilyHint")}</small>
    {siteHelp}
    {kind==="suppliers"&&<aside>{t("masterGuide")}</aside>}
    {kind==="orders"&&!noSite && <aside>{t("sapMulti")}</aside>}
    {kind==="book" && <aside>{t("bookHint")}</aside>}
    {diff.ambiguous && <small role="alert">{t("erpAmbiguous")}</small>}
    {clash && <small role="alert">{t("erpClash")}</small>}
    {retired && <small role="alert">{t("libRetired")}</small>}
    {!sourceReady&&!clash&&!retired&&!diff.ambiguous && <small>{t("revFill")}</small>}
    <button className="primary rev-next" disabled={!sourceReady} onClick={()=>{filter(!!current && count>0);go(1);}}>{t("revNext")}</button>
    {!remote && <details><summary>{t("revOther")}</summary>
      <button className="legacy" onClick={legacy}>{t("erpLegacy")}</button></details>}
    </>}
    {step===1 && <>
    {single&&<small className="mapping-guide">{t("singleBC")}</small>}
    {kind==="orders"&&<small className="mapping-guide">{t("mappingGuide")}</small>}
    <div className="review-status"><b>{count} {t("revPending")} / {headers.length}</b>
      <button className="review-alt" aria-pressed={only} onClick={()=>filter(!only)}>{t(only?"revAll":"revOnly")}</button>
    </div>
    <div className="reading-title"><strong>{t("readSource")}</strong><button type="button" aria-label={t("revHelp")}><Info size={16}/><span role="tooltip">{t("revHelp")}</span></button></div>
    {siteHelp}

    {statuses.length>0&&<small>{t("flagExclude")} · {statuses.filter(r=>r.deleted).map(r=>r.value).join(", ")||"—"}</small>}
    {invalidFlags && <strong role="alert">{t(statuses.length>100?"flagLimit":"sapFlags")}</strong>}
    {map.includes("") && <button className="review-alt" onClick={()=>assign(map.map(v=>v||"ignore"))}>{t("skipUnknown")}</button>}
    {current && diff.removed.length>0 && <aside>{t("revRemoved")} · {diff.removed.join(", ")}</aside>}
    <div className="model-grid field-scopes">
      {fixed&&<label title={t("oneCurrencyHelp")}><span><Coins size={15}/>{t("field_currency")}<Info size={13}/></span>
        <select value={currency} onChange={e=>setFormats({...formats,currency:e.target.value})}>
          <option value="">—</option>
          {Intl.supportedValuesOf("currency").map(code=><option key={code}>{code}</option>)}
        </select>
      </label>}
      {(["item","vendor"] as const).map(k=>mapped(map,k)&&<label key={k} title={t("sapScope")}><span>{k==="item"?<Package size={15}/>:<Users size={15}/>}{t("erpScope")} · {t("field_"+k)}<Info size={13}/></span>
        <select value={k==="item"?itemScope:vendorScope} onChange={e=>(k==="item"?item:vendor)(e.target.value)}>
          <option value="">—</option><option value="local">{t("erpSpecific")}</option><option value="erp">{t("erpCommon")}</option><option value="shared">{t("erpShared")}</option>
        </select>
      </label>)}
    </div>
    <strong>{data.count-header} {t("erpRows")} · {headers.length} {t("erpCols")}</strong>
    {!result && <Loading compact/>}
    {hasFormats && <section className="source-formats">
      <small>{t("readHint")}</small><details><summary>{t("formatExamples")}</summary><p>{t("formatGuide")}</p></details>
      {result?.dates.yearSample&&<label className="format-check">{t("yearOrder")}
      <select value={swap?"ydm":"ymd"} onChange={e=>setFormats({...formats,yearDayFirst:e.target.value==="ydm"})}>
        <option value="ymd">{t("yearMD")}</option><option value="ydm">{t("yearDM")}</option>
      </select>
      <small>{t("yearHint")}</small>
      <strong>{result.dates.yearSample.raw} → {result.dates.yearSample.first?showReading("calendar",result.dates.yearSample.first):t("fmtInvalid")}</strong>
    </label>}
    {checks.map(({field,g,a,b,value,bad,blocked,mode,neutral,status,label})=>{
        if(!g?.sample)return null;
        const ex=g.sample;
        const raw=ex.raw;
        const reading=(v:string)=>showReading(field,v===b?ex.second:ex.first);
        const errors=mode==="conflict"?[g.badA,g.badB]:[bad];
        if(field==="calendar"&&neutral&&result?.dates.yearSample)return <aside key={field} className="format-check"><b>{t("fmt_calendar")} · {g.count.toLocaleString(locale)}</b>{t(swap?"yearDM":"yearMD")}</aside>;
        return <aside key={field} className="format-check" data-blocked={blocked}>
          <b>{t("fmt_"+field)} · {g.count.toLocaleString(locale)}</b>
          <span>{status}</span>
          {mode!=="conflict" && <small>{t("readCell",{row:ex.row,name:headers[ex.column-1]})} · <b>{raw}</b>
            {!blocked && <> → {t("readAs")} <b>{reading(value)}</b></>}</small>}
          {neutral&&<small>{t(mode==="native"?"readLocked":"readIdentical")}</small>}
          {!neutral&&mode!=="conflict"&&<label>{t("readChoice")}
            <small>{t("readFix")}</small>
            <select aria-label={t("readEdit")+" · "+t("fmt_"+field)} aria-invalid={blocked} value={formats[field]} onChange={e=>setFormats({...formats,[field]:e.target.value})}>
              <option value="">{mode==="choose"?t("erpReview"):t("readReset")+" · "+label(mode==="first"?a:b)}</option>
              {[a,b].map(v=><option key={v} value={v}>
                {label(v)} · {(v===a?g.a:g.b)?t("readInvalidCount",{count:v===a?g.a:g.b}):reading(v)}
              </option>)}
            </select>
          </label>}
          {errors.map((e,i)=>e&&(!i||e!==errors[0])?<strong key={i} role="alert">{t("fmtInvalid")} · {e.row} / {e.column} · {headers[e.column-1]} · {e.raw}</strong>:null)}
          {(bad||mode==="conflict")&&<small>{t("readBroken")}</small>}
        </aside>;
      })}
    </section>}
    {only && count===0 && <small role="status">{t("revResolved")}</small>}
    {picking!==undefined&&<FieldPicker requiredFields={must.filter(k=>k!=="currency"||!currency)} index={picking} headers={headers} map={map} initial={initial[picking]}
      orders={kind==="orders"} statusMode={flags} statusRules={map[picking]==="deleted"?formats.statuses:undefined}
      examples={map[picking]==="deleted"?result?.statuses??[]:result?.examples[picking]??[]} choose={(value,rules)=>{
        if(value!==undefined){
          assign(map.map((v,j)=>j===picking?value:v));
          if(value==="deleted"||map[picking]==="deleted")setFormats({...formats,statuses:rules});
        }
        editFlags(false);pickField(undefined);
      }}/>}
    <div className="map-list"><AnimatePresence initial={false}>
      {headers.map((h,i)=>only&&!needs[i]?null:<motion.div className="map-row" data-issue={needs[i]} key={i} layout={animate?"position":false} initial={animate?{opacity:0,height:0}:false} animate={{opacity:1,height:"auto"}} exit={{opacity:0,height:0}} transition={{duration:animate ? .18 : 0}}>
        <div><b>{i+1}. {h||"—"}</b>{must.includes(map[i])&&<small className="field-priority">{t("mappingRequired")}</small>}{current&&diff.added.includes(h)&&<em> · {t("revNew")}</em>}<details className="column-examples">
          <summary>{result?.examples[i]?.slice(0,3).map(v=>v.slice(0,60)).join(" · ")||"—"}</summary>
          <small>{t("sampleHint")}</small>
          {result?.examples[i]?.map(value=><div key={value}>{value}</div>)}
        </details></div>
        <div className="pick-map">
        <button type="button" className="field-trigger" aria-haspopup="dialog" aria-expanded={picking===i}
          aria-label={(h||String(i+1))+" · "+t(!map[i]?"erpReview":map[i]==="ignore"?(kind==="orders"&&primavera?.series===i&&!wrongNumber?"primaveraSeries":"erpIgnore"):"field_"+map[i])}
          onClick={()=>pickField(i)}>
          {t(!map[i]?"erpReview":map[i]==="ignore"?(kind==="orders"&&primavera?.series===i&&!wrongNumber?"primaveraSeries":"erpIgnore"):"field_"+map[i])}<ChevronDown size={16}/>
        </button>
        {map[i]==="deleted"&&kind==="orders"&&!!statuses.length&&<button type="button" className="status-choice review-alt" onClick={()=>{editFlags(true);pickField(i);}}>
          {t("flagChoose")} · {statuses.length} <ChevronDown size={14}/>
        </button>}
        {(map[i]==="vendorCombined"||map[i]==="itemCombined") && (()=> {
          const pair=splitReference(result?.examples[i]?.[0]??"");
          return <small>{pair?pair.code+" → "+pair.name:t("help_"+map[i])}</small>;
        })()}
        {map[i] && map[i]!=="ignore" && <details><summary title={t("help_"+map[i],{defaultValue:t("sapGeneric")})}>ⓘ {t("field_"+map[i])}</summary>
          {t("help_"+map[i],{defaultValue:t("sapGeneric")})}</details>}
        {map[i]!=="ignore" && !must.includes(map[i]) && !(kind==="orders" && ["deleted","returned"].includes(initial[i])) &&
          <button type="button" className="review-alt" onClick={()=>assign(map.map((v,j)=>j===i?"ignore":v))}>{t("erpIgnore")}</button>}
        </div>
      </motion.div>)}
    </AnimatePresence></div>
    {diff.ambiguous && <small role="alert">{t("erpAmbiguous")}</small>}
    {duplicates(map) && <small role="alert">{t(map.includes("unitPrice")&&(map.includes("price")||map.includes("per"))?"priceConflict":"erpDuplicate")}</small>}
    {clash && <small role="alert">{t("erpClash")}</small>}
    {!!missing.length && <small>{t("erpRequired")} · {missing.map(k=>t("field_"+k)).join(", ")}</small>}
    {scopeMissing && <small role="alert">{t("revScope")}</small>}
    <div className="rev-actions"><button onClick={()=>go(0)}>{t("revBack")}</button>
      <button className="primary rev-next" disabled={!valid} onClick={()=>go(2)}>{t(hasFormats?"readApprove":"revSummary")}</button></div>
    </>}
    {step===2 && <>
    <strong>{site==="*"?t("plantAuto"):site} · {source} · {variant} · {t("doc_"+kind)}</strong>
    {!map.includes("receivedQty")&&!map.includes("open")&&statuses.filter(r=>r.receipt).map(r=><small key={r.value}>{r.value} → {t(r.receipt==="full"?"flagFull":"flagNone")}</small>)}
    {!!statuses.length&&<small>{t("flagExclude")} · {statuses.filter(r=>r.deleted).map(r=>r.value).join(", ")||"—"}</small>}
    {currency&&<strong>{t("oneCurrency")} · {currency}</strong>}
    <p>{data.count-header} {t("erpRows")} · {map.filter(v=>v!=="ignore").length} {t("revKept")} · {map.filter(v=>v==="ignore").length} {t("revIgnored")}</p>
    {current && diff.removed.length>0 && <aside>{t("revRemoved")} · {diff.removed.join(", ")}</aside>}
    {hasFormats && <strong>✓ {t("readApproved")}</strong>}
    {checks.map(c=>c.g?.sample?<small key={c.field}>{t("fmt_"+c.field)} · {c.field==="calendar"&&result?.dates.yearSample&&c.neutral?t(swap?"yearDM":"yearMD"):c.status} · {c.g.sample.raw} → {showReading(c.field,c.value===c.b?c.g.sample.second:c.g.sample.first)}</small>:null)}
    <div className="review-list">{headers.map((h,i)=><div key={i}>
      <span>{h}</span><b>→ {t(map[i]==="ignore"?"erpIgnore":"field_"+map[i])}
        {(["vendor","item","vendorCombined","itemCombined"].includes(map[i]))&&" · "+t(scopeLabel(map[i].startsWith("item")?itemScope:vendorScope))}</b>
    </div>)}</div>
    {kind==="orders" && <aside>{t("sapPolicy")}</aside>}
    <p>{t(!writable?"libViewer":remote?"libInfo":"erpLocal")}</p>
    <div className="rev-actions"><button disabled={busy} onClick={()=>go(1)}>{t("revBack")}</button>
    {!valid && <strong role="alert">{t("sapMissing")}</strong>}
    {writable && <button className="primary" disabled={busy||!valid} onClick={async()=>{
      if (!valid || !kind) return;
      const filled=newDestination&&[newSite.name,newSite.address,newSite.postcode,newSite.city,newSite.country].some(s=>s.trim());
      worker.postMessage({newSite:filled?newSite:undefined,profile:{formats:{...(swap?{yearDayFirst:true}:{}),...(statuses.length?{statuses}:{}),...(currency?{currency}:{}),decimal:checks[0].value as Layout["decimal"],calendar:checks[1].value as Layout["calendar"]},site:clean(site),source:clean(source),variant:variant.trim(),kind,headers,map,header,
        itemScope,vendorScope,version:(current?.version??0)+1}});
    }}>{t(remote?"batch_prepare":"batch_local")}</button>}</div>
    </>}
  </ImportStep>;
}
