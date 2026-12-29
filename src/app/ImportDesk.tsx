import {Loading} from "./Loading";
import type {Draft} from "./BatchReview";
import {useEffect,useState,useRef} from "react";
import {useTranslation} from "react-i18next";
import {suggestMapping,mapped,splitReference,fields,required,identify,reconcile,duplicates,type Kind,type Profile,type Mapping} from "../imports/models.ts";
import {interpretation,type Scan,type Layout} from "../imports/formats";
import type {Preview} from "../imports/reader.worker";

type Props={sites:{code:string;name:string}[];file:File;profiles:Profile[];remote:boolean;writable:boolean;busy:boolean;archived:Profile[];save:(d:Draft)=>Promise<boolean>;legacy:()=>void};
export function ImportDesk(props:Props) {
  const {t}=useTranslation();
  const [step,go]=useState(0);
  const reader=useRef<Worker|null>(null);
  const [analysis,show]=useState<{token:string;result:Scan & {examples:string[][]}}>();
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
      if(data.draft){void props.save(data.draft);return;}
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
    {step===0 && <p>{t(props.remote?"libInfo":"erpLocal")}</p>}
    {error ? <p role="alert">{t(error)}</p> : !data ? <Loading label={percent===undefined?t("busy"):t("sheetRead18")+" "+percent+" %"}/> : <>
      {step===0 && <><div className="model-grid">
        {data.sheets.length>0 && <label>{t("erpSheet")}<select value={sheet} onChange={e=>{
          show(undefined);set(undefined);row(1);pick(+e.target.value);
        }}>{data.sheets.map((s,i)=><option key={i} value={i+1}>{s}</option>)}</select></label>}
        <label>{t("erpHeader")}<select value={header} onChange={e=>row(+e.target.value)}>
          {data.rows.slice(0,Math.min(30,data.count-1)).map((r,i)=>
            <option key={i} value={i+1}>{i+1} · {r.slice(0,3).join(" / ").slice(0,50)}</option>)}
        </select></label>
      </div>
      <small>{data.encoding} · {t("erpDetected")} {data.header}</small></>}
      <MappingForm step={step} go={i=>{go(i);document.querySelector("dialog.erp-dialog")?.scrollTo(0,0);}} worker={reader.current!} analysis={analysis} {...props} key={sheet+"-"+header} data={data} header={header}/>
    </>}
    {!props.remote && step===0 && <details><summary>{t("revOther")}</summary>
      <button className="legacy" onClick={props.legacy}>{t("erpLegacy")}</button></details>}
  </section>;
}
const kinds=Object.keys(required) as Kind[];
const clean=(s:string)=>s.trim().toUpperCase();
function MappingForm({sites,profiles,save,header,data,worker,analysis,remote,writable,busy,archived,step,go}:Props & {step:number;go:(i:number)=>void;data:Preview;header:number;worker:Worker;analysis?:{token:string;result:Scan & {examples:string[][]}}}) {
  const {t,i18n}=useTranslation();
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
  const options=Object.keys(fields).map(k=>({key:k,label:t("field_"+k)}))
    .sort((a,b)=>a.label.localeCompare(b.label,locale));
  const [initial]=useState(()=>suggestMapping(headers,data.rows.slice(header)));
  const [map,assign]=useState<Mapping[]>(initial);
  const [model,select]=useState(-1);
  const sap=initial.includes("docType") && initial.includes("order") && initial.includes("amount");
  const [source,erp]=useState(""),[site,plant]=useState(sap && initial.includes("site")?"*":""),[variant,name]=useState(sap?"ME80FN":"");
  const [kind,report]=useState<Kind|"">(()=>identify(headers));
  const [itemScope,item]=useState(""),[vendorScope,vendor]=useState("");
  const [formats,setFormats]=useState<Layout>({decimal:"",calendar:""});
  const token=JSON.stringify([header,map]);
  useEffect(()=>{worker.postMessage({header,map,token});},[worker,header,map,token]);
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
      t(mode==="choose"||bad?"readManual":"readAuto")+" · "+label(value);
    return {field,g,a,b,value,bad,blocked,mode,neutral,status,label};
  });
  const hasFormats=checks.some(c=>c.g?.count);
  const [only,filter]=useState(false);
  const [saved,done]=useState(false);
  const current=profiles[model];
  const diff=reconcile(headers,current);
  const must:Mapping[]=kind==="orders"?["order","line","qty","unit","amount","date","vendor","currency",...(site.trim()==="*"?["site" as const]:[])]:kind?required[kind]:[];
  const missing=must.filter(k=>!mapped(map,k));
  const invalidFlags=kind==="orders" && initial.some((v,i)=>(v==="deleted"||v==="returned")&&map[i]!==v);
  const clash=profiles.some((p,i)=>i!==model && p.source===clean(source) && p.site===clean(site)
    && p.kind===kind && clean(p.variant)===clean(variant));
  const retired=archived.some(p=>p.source===clean(source)&&p.site===clean(site)&&p.kind===kind&&clean(p.variant)===clean(variant));
  const sourceReady=kind&&clean(source)&&clean(site)&&variant.trim()&&!clash&&!retired&&!diff.ambiguous;
  const needs=map.map((v,i)=>!v || map.some((k,j)=>i!==j && duplicates([v,k])));
  const count=needs.filter(Boolean).length;
  const scopeMissing=(mapped(map,"item")&&!itemScope)||(mapped(map,"vendor")&&!vendorScope);
  const plants=[...new Set((result?.examples[map.indexOf("site")]??[]).map(clean))];
  const mismatch=site.trim()==="*"?kind!=="orders":plants.some(code=>code!==clean(site));
  const suggestedSite=plants.length===1?plants[0]:kind==="orders"?"*":"";
  const valid=!mismatch && sourceReady && !invalidFlags && result && !checks.some(c=>c.blocked) && !missing.length && !duplicates(map) && !count && !scopeMissing;
  function choose(i:number) {
    const p=profiles[i];
    setFormats(p?.formats??{decimal:"",calendar:""});
    filter(false);select(i);assign(p?reconcile(headers,p).map:initial);
    erp(p?.source??"");plant(p?.site??(sap&&initial.includes("site")?"*":""));name(p?.variant??(sap?"ME80FN":""));report(p?.kind??identify(headers));
    item(p?.itemScope??"");vendor(p?.vendorScope??"");
  }
  const siteHelp=<>
    {!!plants.length&&<small>{t("plantFound")} · {plants.join(", ")}{plants.length===20?" …":""}</small>}
    {mismatch&&site.trim()&&<aside role="alert">
      {t(site.trim()==="*"?"starOrders":"siteDiff")} {current&&t("copyPlant")}
      {!current&&suggestedSite&&<button type="button" onClick={()=>plant(suggestedSite)}>{t("usePlant")} {suggestedSite}</button>}
    </aside>}
  </>;
  if (saved) return <p role="status">{t("erpSaved")}</p>;
  return <>
    {step===0 && <>
    <label>{t("erpModel")}<select className="choose-model" value={model} onChange={e=>choose(+e.target.value)}>
      <option value={-1}>{t("erpNew")}</option>
      {profiles.map((p,i)=><option key={i} value={i}>
        {reconcile(headers,p).exact?"✓ ":""}{p.site} · {p.source} · {t("doc_"+p.kind)} · {p.variant} v{p.version}
      </option>)}
    </select></label>
    {model===-1 && profiles.some(p=>reconcile(headers,p).exact) && <small>{t("erpFound")}</small>}
    {current && <button className="review-alt" onClick={()=>{select(-1);plant("");name("");}}>{t("libCopy")}</button>}
    {current && <aside>
      {diff.exact?t("erpSame"):t("erpDrift")}
      {current.header!==header && <p>{t("erpHeader")} · {current.header} → {header}</p>}
      {!!diff.added.length && <p>+ {diff.added.join(", ")}</p>}
      {!!diff.removed.length && <p>− {diff.removed.join(", ")}</p>}
    </aside>}
    <div className="model-grid">
      {remote&&<label>{t("plantChoice")}<select disabled={!!current} value={site==="*"||sites.some(s=>s.code===site)?site:""}
        onChange={e=>plant(e.target.value)}>
        <option value="">{t("plantNew")}</option>
        {kind==="orders"&&<option value="*">{t("plantAuto")}</option>}
        {sites.map(s=><option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
      </select><small>{t("plantHint")}</small></label>}
      <label>{t("erpSite")}<input disabled={!!current} value={site} placeholder={suggestedSite||"B2"} maxLength={60} onChange={e=>plant(e.target.value)}/></label>
      <label>{t("erpSource")}<input disabled={!!current} value={source} placeholder="SAP:100 / SAGE:01" maxLength={80} onChange={e=>erp(e.target.value)}/><small>{t("sourceFamilyHint")}</small></label>
      <label>{t("erpDoc")}<select disabled={!!current} value={kind} onChange={e=>report(e.target.value as Kind)}>
        <option value="">—</option>{kinds.map(k=><option key={k} value={k}>{t(k==="suppliers"?"sapMaster":"doc_"+k)}</option>)}
      </select></label>
      <label>{t("erpVariant")}<input disabled={!!current} placeholder="ME80FN" value={variant} maxLength={80} onChange={e=>name(e.target.value)}/></label>
    </div>
    {siteHelp}
    {kind==="suppliers"&&<aside>{t("masterGuide")}</aside>}
    {kind==="orders" && <aside>{t("sapMulti")}</aside>}
    {kind==="book" && <aside>{t("bookHint")}</aside>}
    {diff.ambiguous && <small role="alert">{t("erpAmbiguous")}</small>}
    {clash && <small role="alert">{t("erpClash")}</small>}
    {retired && <small role="alert">{t("libRetired")}</small>}
    {!sourceReady&&!clash&&!retired&&!diff.ambiguous && <small>{t("revFill")}</small>}
    <button className="primary rev-next" disabled={!sourceReady} onClick={()=>{filter(!!current && count>0);go(1);}}>{t("revNext")}</button>
    </>}
    {step===1 && <>
    <div className="review-status"><b>{count} {t("revPending")} / {headers.length}</b>
      <button className="review-alt" aria-pressed={only} onClick={()=>filter(!only)}>{t(only?"revAll":"revOnly")}</button>
    </div>
    <small>{t("revHelp")}</small>
    {siteHelp}
    {kind==="orders" && <aside>{t("sapScope")}</aside>}
    {invalidFlags && <strong role="alert">{t("sapFlags")}</strong>}
    {map.includes("") && <button className="review-alt" onClick={()=>assign(map.map(v=>v||"ignore"))}>{t("skipUnknown")}</button>}
    {current && diff.removed.length>0 && <aside>{t("revRemoved")} · {diff.removed.join(", ")}</aside>}
    <div className="model-grid">
      {(["item","vendor"] as const).map(k=>mapped(map,k)&&<label key={k}>{t("erpScope")} · {t("field_"+k)}
        <select value={k==="item"?itemScope:vendorScope} onChange={e=>(k==="item"?item:vendor)(e.target.value)}>
          <option value="">—</option><option value="local">{t("erpSpecific")}</option><option value="shared">{t("erpShared")}</option>
        </select>
      </label>)}
    </div>
    <strong>{data.count-header} {t("erpRows")} · {headers.length} {t("erpCols")}</strong>
    {!result && <Loading compact/>}
    {hasFormats && <section className="source-formats">
      <strong>{t("readSource")}</strong><small>{t("readHint")}</small>
      {checks.map(({field,g,a,b,value,bad,blocked,mode,neutral,status,label})=>{
        if(!g?.sample)return null;
        const ex=g.sample;
        const raw=ex.raw;
        const reading=(v:string)=>showReading(field,v===b?ex.second:ex.first);
        const errors=mode==="conflict"?[g.badA,g.badB]:[bad];
        return <aside key={field} className="format-check" data-blocked={blocked}>
          <b>{t("fmt_"+field)} · {g.count.toLocaleString(locale)}</b>
          <span>{status}</span>
          {mode!=="conflict" && <small>{t("readCell",{row:ex.row,name:headers[ex.column-1]})} · <b>{raw}</b>
            {!blocked && <> → {t("readAs")} <b>{reading(value)}</b></>}</small>}
          {(mode==="choose" || (!!bad && mode!=="conflict")) && <label>{t("readChoice")}
            <select value={formats[field]} onChange={e=>setFormats({...formats,[field]:e.target.value})}>
              <option value="">{mode==="choose"?t("erpReview"):t("readReset")+" · "+label(mode==="first"?a:b)}</option>
              {[a,b].map(v=><option key={v} value={v} disabled={!!(v===a?g.a:g.b)}>
                {label(v)} · {(v===a?g.a:g.b)? "—":reading(v)}
              </option>)}
            </select>
          </label>}
          {errors.map((e,i)=>e&&(!i||e!==errors[0])?<strong key={i} role="alert">{t("fmtInvalid")} · {e.row} / {e.column} · {e.raw}</strong>:null)}
        </aside>;
      })}
    </section>}
    {only && count===0 && <small role="status">{t("revResolved")}</small>}
    <div className="map-list">
      {headers.map((h,i)=>only&&!needs[i]?null:<div className="map-row" data-issue={needs[i]} key={i}>
        <div><b>{i+1}. {h||"—"}</b>{current&&diff.added.includes(h)&&<em> · {t("revNew")}</em>}<details className="column-examples">
          <summary>{result?.examples[i]?.slice(0,3).map(v=>v.slice(0,60)).join(" · ")||"—"}</summary>
          <small>{t("sampleHint")}</small>
          {result?.examples[i]?.map(value=><div key={value}>{value}</div>)}
        </details></div>
        <div className="pick-map">
        <select aria-label={h||String(i+1)} value={map[i]} onChange={e=>assign(map.map((v,j)=>j===i?e.target.value as Mapping:v))}>
          <option value="">{t("erpReview")}</option><option value="ignore">{t("erpIgnore")}</option>
          {options.map(({key,label})=><option key={key} value={key}>{label}</option>)}
        </select>
        {(map[i]==="vendorCombined"||map[i]==="itemCombined") && (()=> {
          const pair=splitReference(result?.examples[i]?.[0]??"");
          return <small>{pair?pair.code+" → "+pair.name:t("help_"+map[i])}</small>;
        })()}
        {map[i] && map[i]!=="ignore" && <details><summary title={t("help_"+map[i],{defaultValue:t("sapGeneric")})}>ⓘ {t("field_"+map[i])}</summary>
          {t("help_"+map[i],{defaultValue:t("sapGeneric")})}</details>}
        {map[i]!=="ignore" && !must.includes(map[i]) && !(kind==="orders" && ["deleted","returned"].includes(initial[i])) &&
          <button type="button" className="review-alt" onClick={()=>assign(map.map((v,j)=>j===i?"ignore":v))}>{t("erpIgnore")}</button>}
        </div>
      </div>)}
    </div>
    {diff.ambiguous && <small role="alert">{t("erpAmbiguous")}</small>}
    {duplicates(map) && <small role="alert">{t("erpDuplicate")}</small>}
    {clash && <small role="alert">{t("erpClash")}</small>}
    {!!missing.length && <small>{t("erpRequired")} · {missing.map(k=>t("field_"+k)).join(", ")}</small>}
    {scopeMissing && <small role="alert">{t("revScope")}</small>}
    <div className="rev-actions"><button onClick={()=>go(0)}>{t("revBack")}</button>
      <button className="primary rev-next" disabled={!valid} onClick={()=>go(2)}>{t(hasFormats?"readApprove":"revSummary")}</button></div>
    </>}
    {step===2 && <>
    <strong>{site} · {source} · {variant} · {t("doc_"+kind)}</strong>
    <p>{data.count-header} {t("erpRows")} · {map.filter(v=>v!=="ignore").length} {t("revKept")} · {map.filter(v=>v==="ignore").length} {t("revIgnored")}</p>
    {current && diff.removed.length>0 && <aside>{t("revRemoved")} · {diff.removed.join(", ")}</aside>}
    {hasFormats && <strong>✓ {t("readApproved")}</strong>}
    {checks.map(c=>c.g?.sample?<small key={c.field}>{t("fmt_"+c.field)} · {c.status} · {c.g.sample.raw} → {showReading(c.field,c.value===c.b?c.g.sample.second:c.g.sample.first)}</small>:null)}
    <div className="review-list">{headers.map((h,i)=><div key={i}>
      <span>{h}</span><b>→ {t(map[i]==="ignore"?"erpIgnore":"field_"+map[i])}
        {(["vendor","item","vendorCombined","itemCombined"].includes(map[i]))&&" · "+t((map[i].startsWith("item")?itemScope:vendorScope)==="shared"?"erpShared":"erpSpecific")}</b>
    </div>)}</div>
    {kind==="orders" && <aside>{t("sapPolicy")}</aside>}
    <p>{t(!writable?"libViewer":remote?"libInfo":"erpLocal")}</p>
    <div className="rev-actions"><button disabled={busy} onClick={()=>go(1)}>{t("revBack")}</button>
    {!valid && <strong role="alert">{t("sapMissing")}</strong>}
    {writable && <button className="primary" disabled={busy||!valid} onClick={async()=>{
      if (!valid || !kind) return;
      worker.postMessage({profile:{formats:{decimal:checks[0].value as Layout["decimal"],calendar:checks[1].value as Layout["calendar"]},site:clean(site),source:clean(source),variant:variant.trim(),kind,headers,map,header,
        itemScope,vendorScope,version:(current?.version??0)+1}});
    }}>{t(remote?"batch_prepare":"batch_local")}</button>}</div>
    </>}
  </>;
}
