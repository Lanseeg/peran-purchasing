import {DeskTools} from "./DeskTools";
import {useContext,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChevronLeft,ChevronRight,Plus,Search,ShieldCheck} from "lucide-react";
import {More,useListPosition} from "./Progressive";
import {histories,reference,status} from "./qualification-status";
import type {Library,Save} from "./TechnicalLibrary";
import type {Decision,Vendor} from "../db/qualifications";

type Props={product?:boolean;fixedItem?:string;fixed?:string;data:Library;initial:string;writable:boolean;disabled:boolean;save:Save;edit:(on:boolean)=>void};
const kinds=["supplier","material","process"];
const states=["approved","soon","expired","future","pending","blocked","review"];
const vendor=(v:Vendor)=>v.code+" · "+v.name;
const matches=(text:string,query:string)=>text.toLowerCase().includes(query.trim().toLowerCase());

export function Qualifications({product=false,fixedItem,fixed,data,initial,writable,disabled,save,edit}:Props){
  const {t,i18n}=useTranslation();
  const {jump}=useContext(DeskTools);
  const items=new Map(data.products.map(i=>[i.id,i]));
  const [itemQuery,lookup]=useState("");
  const embedded=!!(fixed||fixedItem);
  const [subject,select]=useState(product);
  const date=(s:string)=>new Date(s+"T00:00:00").toLocaleDateString(i18n.language);
  const [document,chooseDoc]=useState(initial);
  const [kind,chooseKind]=useState("");
  const [state,chooseState]=useState("");
  const [client,chooseClient]=useState("");
  const [sort,order]=useState("expiry");
  const [query,search]=useState("");
  const [limit,more]=useState(25);
  const [selected,open]=useState<Decision[]|undefined>(embedded?[]:undefined);
  const [writing,write]=useState(embedded);
  const [decision,decide]=useState("pending");
  const [start,begin]=useState("");
  const [term,find]=useState("");
  const {panel,remember}=useListPosition(data,!!selected&&!embedded);
  const docs=new Map(data.documents.map(d=>[d.id,d]));
  const suppliers=new Map(data.suppliers.map(v=>[v.id,v]));
  const available=data.suppliers.filter(v=>!v.archived);
  const attached=new Set(data.links.filter(l=>l.item===fixedItem).map(l=>l.document));
  const associated=new Set(data.links.filter(l=>l.document===document).map(l=>l.item));
  const forClient=(d:Library["documents"][number])=>!client||client===(d.kind==="customer"?"c:"+d.issuer.trim().toLowerCase():"-");
  const activeDocs=data.documents.filter(d=>!d.archived&&forClient(d)).sort((a,b)=>Number(attached.has(b.id))-Number(attached.has(a.id)));
  const ready=(product?data.products.some(i=>!i.archived):available.length>0)&&activeDocs.length>0;
  const clients=new Map<string,string>();
  for(const d of data.documents)if(d.kind==="customer")clients.set(d.issuer.trim().toLowerCase(),d.issuer.trim());
  const rows=histories(data.records.filter(d=>(d.kind==="product")===product)).map(history=>{
    const d=history[0],v=d.supplier?suppliers.get(d.supplier):undefined,doc=docs.get(d.document)!;
    return {d,history,v,doc,customer:doc.kind==="customer"?doc.issuer.trim().toLowerCase():null,stage:status(d,data.today,!!v?.archived||doc.archived||!!items.get(d.item??"")?.archived)};
  }).filter(({d,v,doc})=>forClient(doc)&&(!kind||d.kind===kind)&&(!document||d.document===document)&&
    matches([v&&vendor(v),d.item&&vendor(items.get(d.item)!),d.scope,d.evidence,reference(doc),doc.title].join(" "),query));
  const visible=rows.filter(r=>!state||r.stage===state)
    .sort((a,b)=>{
      if(sort!=="expiry"&&a.customer!==b.customer){
        if(a.customer===null)return 1;
        if(b.customer===null)return -1;
        return a.customer.localeCompare(b.customer,i18n.language)*(sort==="asc"?1:-1);
      }
      return (a.d.expires||"9999").localeCompare(b.d.expires||"9999");
    });
  const current=selected?.[0];
  const supplier=current?.supplier?suppliers.get(current.supplier):undefined;
  const doc=current&&docs.get(current.document)!;
  const inactive=!!(supplier?.archived||doc?.archived||items.get(current?.item??"")?.archived);
  function reset(){
    chooseClient("");order("expiry");chooseDoc("");chooseKind("");chooseState("");search("");more(25);
  }
  function show(history:Decision[]){
    remember();open(history);edit(true);write(!history.length);decide("pending");begin("");find("");lookup("");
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
      <select hidden={product} aria-label={t("qKind")} value={kind} onChange={e=>{chooseKind(e.target.value);more(25);}}>
        <option value="">{t("techAll")}</option>{options}
      </select>
      <select aria-label={t("qDoc")} value={document} onChange={e=>{chooseDoc(e.target.value);more(25);}}>
        <option value="">{t("qEveryDoc")}</option>
        {data.documents.filter(forClient).map(d=><option key={d.id} value={d.id}>{reference(d)}{d.archived?" · "+t("techArchived"):""}</option>)}
      </select>
    </div>
    <div className="tech-filters">
      <select aria-label={t("qClients")} value={client} onChange={e=>{chooseClient(e.target.value);chooseDoc("");more(25);}}>
        <option value="">{t("qClients")}</option>
        {[...clients].sort((a,b)=>a[1].localeCompare(b[1],i18n.language)).map(([key,name])=><option key={key} value={"c:"+key}>{name}</option>)}
        <option value="-">{t("qNoClient")}</option>
      </select>
      <select aria-label={t("qSort")} value={sort} onChange={e=>{order(e.target.value);more(25);}}>
        <option value="expiry">{t("qExpirySort")}</option>
        <option value="asc">{t("qClientAsc")}</option>
        <option value="desc">{t("qClientDesc")}</option>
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
      {(state||query||kind||document||client||sort!=="expiry")&&<button onClick={reset}>{t("qReset")}</button>}
      {writable&&ready&&<button className="tech-add" disabled={disabled} onClick={()=>show([])}><Plus size={16}/>{t("qNew")}</button>}
    </div>
    {!ready&&writable&&<p>{t(product?"qProductNeed":"qNeed")}</p>}
    {!visible.length&&<p className="tech-empty">{t("qEmpty")}</p>}
    <div>{visible.slice(0,limit).map(({d,history,v,doc,stage})=>
      <button key={d.id} className="tech-row" onClick={()=>show(history)} disabled={disabled}>
        <span>{v&&<small>{vendor(v)}</small>}{d.item&&<strong>{vendor(items.get(d.item)!)}</strong>}<strong>{t("q_"+d.kind)} · {d.scope}</strong>
          <small>{reference(doc)}</small></span>
        <span><b data-stage={stage}>{t("q_"+stage)}</b>{d.expires&&<small>{date(d.expires)}</small>}</span>
        <ChevronRight size={16}/>
      </button>)}</div>
    <More shown={limit} total={visible.length} load={()=>more(n=>n+25)}/></>:<>
    <div className="tech-line"><button onClick={back} disabled={disabled}><ChevronLeft size={16}/>{t("techBack")}</button></div>
    {current&&doc&&<div className="tech-card">
      <small>{t("q_"+current.kind)} · {reference(doc)}</small>
      {supplier&&<button onClick={()=>jump({kind:"supplier",code:supplier.code},supplier.archived)}>{vendor(supplier)} <ChevronRight size={16}/></button>}
      {current.item&&<button onClick={()=>{const i=items.get(current.item!)!;jump({kind:"item",code:i.code},i.archived);}}>{vendor(items.get(current.item)!)} <ChevronRight size={16}/></button>}<strong>{current.scope}</strong>
      <b>{t("q_"+status(current,data.today,inactive))}</b>
      {inactive?<p>{t("qInactive")}</p>:writable&&!writing&&
        <button disabled={disabled} onClick={()=>{write(true);decide("pending");begin("");}}><ShieldCheck size={16}/>{t("qUpdate")}</button>}
    </div>}
    {writing&&<form onSubmit={submit}>
      {!current&&<>
        {fixed?<><input type="hidden" name="supplier" value={fixed}/><strong className="wide">{vendor(suppliers.get(fixed)!)}</strong></>:<>
        <label className="wide">{t("qVendorSearch")}<input type="search" value={term} onChange={e=>find(e.target.value)}/></label>
        <label className="wide">{t("q_supplier")}<select key={term} required={!subject} defaultValue="" name="supplier">
          <option value="" disabled={!subject}>{subject?t("qNoVendor"):"-"}</option>
          {available.filter(v=>matches(vendor(v),term)).map(v=><option key={v.id} value={v.id}>{vendor(v)}</option>)}
        </select></label></>}
        <label className="wide">{t("qDoc")}<select required name="document" defaultValue={docs.get(document)?.archived?"":document||(attached.size===1&&attached.has(activeDocs[0]?.id)?activeDocs[0].id:"")}>
          <option value="" disabled>—</option>
          {activeDocs.map(d=><option key={d.id} value={d.id}>{reference(d)} · {d.title}</option>)}
        </select></label>
        {fixed&&<label>{t("qKind")}<select value={subject?"product":"vendor"} onChange={e=>select(e.target.value==="product")}>
          <option value="vendor">{t("vendorQual18")}</option><option value="product">{t("productQual18")}</option>
        </select></label>}
        {subject?<><input name="kind" type="hidden" value="product"/>
          {fixedItem?<><input name="item" type="hidden" value={fixedItem}/><strong>{vendor(items.get(fixedItem)!)}</strong></>:<>
            <label>{t("articleSearch")}<input type="search" value={itemQuery} onChange={e=>lookup(e.target.value)}/></label>
            <label>{t("item")}<select key={itemQuery} required name="item" defaultValue=""><option disabled value="">-</option>
              {data.products.filter(i=>!i.archived&&matches(vendor(i),itemQuery)).sort((a,b)=>Number(associated.has(b.id))-Number(associated.has(a.id))).slice(0,100).map(i=><option key={i.id} value={i.id}>{vendor(i)}</option>)}
            </select></label>
          </>}
        </>:<label>{t("qKind")}<select name="kind" defaultValue={kind||"supplier"}>{options}</select></label>}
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
