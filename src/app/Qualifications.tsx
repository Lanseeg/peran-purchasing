import {useState} from "react";
import {useTranslation} from "react-i18next";
import {ChevronLeft,ChevronRight,Plus,Search,ShieldCheck} from "lucide-react";
import {More,useListPosition} from "./Progressive";
import {histories,reference,status} from "./qualification-status";
import type {Library,Save} from "./TechnicalLibrary";
import type {Decision,Vendor} from "../db/qualifications";

type Props={fixed?:string;data:Library;initial:string;writable:boolean;disabled:boolean;save:Save;edit:(on:boolean)=>void};
const kinds=["supplier","material","process"];
const states=["approved","soon","expired","future","pending","blocked","review"];
const vendor=(v:Vendor)=>v.code+" · "+v.name;
const matches=(text:string,query:string)=>text.toLowerCase().includes(query.trim().toLowerCase());

export function Qualifications({fixed,data,initial,writable,disabled,save,edit}:Props){
  const {t,i18n}=useTranslation();
  const date=(s:string)=>new Date(s+"T00:00:00").toLocaleDateString(i18n.language);
  const [document,chooseDoc]=useState(initial);
  const [kind,chooseKind]=useState("");
  const [state,chooseState]=useState("");
  const [query,search]=useState("");
  const [limit,more]=useState(25);
  const [selected,open]=useState<Decision[]|undefined>(fixed?[]:undefined);
  const [writing,write]=useState(!!fixed);
  const [decision,decide]=useState("pending");
  const [start,begin]=useState("");
  const [term,find]=useState("");
  const {panel,remember}=useListPosition(data,!!selected&&!fixed);
  const docs=new Map(data.documents.map(d=>[d.id,d]));
  const suppliers=new Map(data.suppliers.map(v=>[v.id,v]));
  const available=data.suppliers.filter(v=>!v.archived);
  const activeDocs=data.documents.filter(d=>!d.archived);
  const ready=available.length>0&&activeDocs.length>0;
  const rows=histories(data.records).map(history=>{
    const d=history[0],v=suppliers.get(d.supplier)!,doc=docs.get(d.document)!;
    return {d,history,v,doc,stage:status(d,data.today,v.archived||doc.archived)};
  }).filter(({d,v,doc})=>(!kind||d.kind===kind)&&(!document||d.document===document)&&
    matches([vendor(v),d.scope,d.evidence,reference(doc),doc.title].join(" "),query));
  const visible=rows.filter(r=>!state||r.stage===state)
    .sort((a,b)=>(a.d.expires||"9999").localeCompare(b.d.expires||"9999"));
  const current=selected?.[0];
  const supplier=current&&suppliers.get(current.supplier)!;
  const doc=current&&docs.get(current.document)!;
  const inactive=!!(supplier?.archived||doc?.archived);
  function reset(){
    chooseDoc("");chooseKind("");chooseState("");search("");more(25);
  }
  function show(history:Decision[]){
    remember();open(history);edit(true);write(!history.length);decide("pending");begin("");find("");
  }
  function back(){open(undefined);edit(false);write(false);}
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const values=Object.fromEntries(new FormData(e.currentTarget));
    if(await save({...values,operation:"qualify",previous:current?.id})){
      reset();back();
    }
  }
  const options=kinds.map(k=><option key={k} value={k}>{t("q_"+k)}</option>);
  return <section className="tech-body" ref={panel}>
    {!selected?<><div className="tech-filters">
      <label className="tech-search"><Search size={16}/><input type="search" aria-label={t("qSearch")} placeholder={t("qSearch")}
        value={query} onChange={e=>{search(e.target.value);more(25);}}/></label>
      <select aria-label={t("qKind")} value={kind} onChange={e=>{chooseKind(e.target.value);more(25);}}>
        <option value="">{t("techAll")}</option>{options}
      </select>
      <select aria-label={t("qDoc")} value={document} onChange={e=>{chooseDoc(e.target.value);more(25);}}>
        <option value="">{t("qEveryDoc")}</option>
        {data.documents.map(d=><option key={d.id} value={d.id}>{reference(d)}{d.archived?" · "+t("techArchived"):""}</option>)}
      </select>
    </div>
    <div className="tech-line tech-summary">
      {["","soon","expired","review"].map(s=><button key={s} aria-pressed={state===s} onClick={()=>{chooseState(s);more(25);}}>
        <b>{rows.filter(r=>!s||r.stage===s).length}</b>{t("q_"+(s||"all"))}
      </button>)}
    </div>
    <div className="tech-line">
      <select aria-label={t("qStatus")} value={state} onChange={e=>{chooseState(e.target.value);more(25);}}>
        <option value="">{t("q_all")}</option>
        {states.map(s=><option key={s} value={s}>{t("q_"+s)}</option>)}
      </select>
      {(state||query||kind||document)&&<button onClick={reset}>{t("qReset")}</button>}
      {writable&&ready&&<button className="tech-add" disabled={disabled} onClick={()=>show([])}><Plus size={16}/>{t("qNew")}</button>}
    </div>
    {!ready&&writable&&<p>{t("qNeed")}</p>}
    {!visible.length&&<p className="tech-empty">{t("qEmpty")}</p>}
    <div>{visible.slice(0,limit).map(({d,history,v,doc,stage})=>
      <button key={d.id} className="tech-row" onClick={()=>show(history)} disabled={disabled}>
        <span><small>{vendor(v)}</small><strong>{t("q_"+d.kind)} · {d.scope}</strong>
          <small>{reference(doc)}</small></span>
        <span><b data-stage={stage}>{t("q_"+stage)}</b>{d.expires&&<small>{date(d.expires)}</small>}</span>
        <ChevronRight size={16}/>
      </button>)}</div>
    <More shown={limit} total={visible.length} load={()=>more(n=>n+25)}/></>:<>
    <div className="tech-line"><button onClick={back} disabled={disabled}><ChevronLeft size={16}/>{t("techBack")}</button></div>
    {current&&supplier&&doc&&<div className="tech-card">
      <small>{t("q_"+current.kind)} · {reference(doc)}</small>
      <h3>{vendor(supplier)}</h3><strong>{current.scope}</strong>
      <b>{t("q_"+status(current,data.today,inactive))}</b>
      {inactive?<p>{t("qInactive")}</p>:writable&&!writing&&
        <button disabled={disabled} onClick={()=>{write(true);decide("pending");begin("");}}><ShieldCheck size={16}/>{t("qUpdate")}</button>}
    </div>}
    {writing&&<form onSubmit={submit}>
      {!current&&<>
        {fixed?<><input type="hidden" name="supplier" value={fixed}/><strong className="wide">{vendor(suppliers.get(fixed)!)}</strong></>:<>
        <label className="wide">{t("qVendorSearch")}<input type="search" value={term} onChange={e=>find(e.target.value)}/></label>
        <label className="wide">{t("q_supplier")}<select key={term} required defaultValue="" name="supplier">
          <option value="" disabled>—</option>
          {available.filter(v=>matches(vendor(v),term)).map(v=><option key={v.id} value={v.id}>{vendor(v)}</option>)}
        </select></label></>}
        <label className="wide">{t("qDoc")}<select required name="document" defaultValue={docs.get(document)?.archived?"":document}>
          <option value="" disabled>—</option>
          {activeDocs.map(d=><option key={d.id} value={d.id}>{reference(d)} · {d.title}</option>)}
        </select></label>
        <label>{t("qKind")}<select name="kind" defaultValue={kind||"supplier"}>{options}</select></label>
        <label>{t("qScope")}<input name="scope" maxLength={160} required/></label>
      </>}
      <label className="wide">{t("qDecision")}<select name="decision" value={decision} onChange={e=>decide(e.target.value)}>
        {["pending","approved","blocked"].map(s=><option key={s} value={s}>{t("qual_"+s)}</option>)}
      </select></label>
      <label>{t("qStart")}<input type="date" name="starts" value={start} onChange={e=>begin(e.target.value)} required={decision==="approved"}/></label>
      <label>{t("qEnd")}<input type="date" name="expires" min={start||undefined}/></label>
      <label className="wide">{t("qEvidence")}<input name="evidence" maxLength={500} required={decision==="approved"}/></label>
      <label className="wide">{t("qNotes")}<textarea rows={3} name="notes" maxLength={1000}/></label>
      <p>{t("qCheck")}</p>
      <div className="tech-line wide">
        <button type="button" disabled={disabled} onClick={()=>current?write(false):back()}>{t("cancel")}</button>
        <button className="tech-add" type="submit" disabled={disabled}>{t("techSave")}</button>
      </div>
    </form>}
    {current&&<><h3>{t("qHistory")}</h3>
      {selected.map(d=><div className="tech-card" key={d.id}>
        <strong>#{d.revision} · {t("qual_"+d.decision)} · {date(d.created)}</strong>
        {d.starts&&<small>{t("qStart")} · {date(d.starts)}</small>}
        {d.expires&&<small>{t("qEnd")} · {date(d.expires)}</small>}
        {d.evidence&&<p>{t("qEvidence")} · {d.evidence}</p>}{d.notes&&<p>{d.notes}</p>}
      </div>)}</>}
    </>}
  </section>;
}
