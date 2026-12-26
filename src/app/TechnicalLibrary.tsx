import {Loading} from "./Loading";
import {reference} from "./qualification-status";
import {Qualifications} from "./Qualifications";
import type {Decision,Vendor} from "../db/qualifications";
import "./technical.scss";
import {useContext,useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {Archive,BookOpenCheck,ChevronLeft,ChevronRight,ExternalLink,FilePlus2,History,RefreshCw,Search} from "lucide-react";
import {DeskTools} from "./DeskTools";
import {More,useListPosition} from "./Progressive";
import type {TechnicalDoc} from "../db/technical";

export type Library={products:Vendor[];links:{item:string;document:string}[];documents:TechnicalDoc[];records:Decision[];suppliers:Vendor[];today:string};
type Change=Record<string,unknown>;
export type Save=(change:Change)=>Promise<boolean>;

async function request(organization:string,expectedUser:string,signal:AbortSignal,change?:Change):Promise<Library>{
  const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
    signal,body:JSON.stringify({action:"technical",organization,expectedUser,change})});
  const data=await res.json();
  if(!res.ok)throw Error(data.issue);
  return data;
}

export function TechnicalLibrary({writable}:{writable:boolean}){
  const {t}=useTranslation();
  const {organization,expectedUser,busy}=useContext(DeskTools);
  const [data,set]=useState<Library>();
  const [pending,wait]=useState(true);
  const [message,tell]=useState("");
  const alert=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(message&&message!=="techSaved")alert.current?.focus();},[message]);
  const [retry,reload]=useState(0);
  function failed(e:unknown){
    tell(e instanceof Error&&["techConflict","techMigration","techInvalid"].includes(e.message)?e.message:"techFailure");
  }
  useEffect(()=>{
    const c=new AbortController();
    request(organization,expectedUser,AbortSignal.any([c.signal,AbortSignal.timeout(20000)]))
      .then(result=>{if(!c.signal.aborted)set(result);})
      .catch(e=>{if(!c.signal.aborted)failed(e);})
      .finally(()=>{if(!c.signal.aborted)wait(false);});
    return ()=>c.abort();
  },[organization,expectedUser,retry]);
  const save:Save=async change=>{
    if(pending||busy||!writable)return false;
    wait(true);tell("");
    try{
      set(await request(organization,expectedUser,AbortSignal.timeout(25000),change));
      tell("techSaved");
      return true;
    }catch(e){failed(e);return false;}
    finally{wait(false);}
  };
  useEffect(()=>{
    const refresh=()=>reload(n=>n+1);
    window.addEventListener("peran:reference",refresh);
    return ()=>window.removeEventListener("peran:reference",refresh);
  },[]);
  const [product,products]=useState(false);
  const [editing,edit]=useState(false);
  const [filter,tab]=useState<string>();
  const changeView=(id?:string,isProduct=false)=>{products(isProduct);tab(id);edit(false);tell("");};
  const form=(value:boolean)=>{edit(value);tell(m=>!value&&m==="techSaved"?m:"");};
  return <section className="tech" aria-busy={pending}>
    {!editing&&<div className="tech-line">
      <button disabled={pending} aria-pressed={filter===undefined} onClick={()=>changeView()}><BookOpenCheck size={16}/>{t("techTitle")}</button>
      <button disabled={pending} aria-pressed={filter!==undefined&&!product} onClick={()=>changeView("")}>{t("vendorQual18")}</button>
      <button disabled={pending} aria-pressed={filter!==undefined&&product} onClick={()=>changeView("",true)}>{t("productQual18")}</button>
      <button title={t("refreshData")} aria-label={t("refreshData")} disabled={pending}
        onClick={()=>{wait(true);tell("");reload(n=>n+1);}}><RefreshCw size={16}/></button>
    </div>}
    {pending&&<Loading compact={!!data}/>}
    {message&&<p tabIndex={-1} ref={alert} role={message==="techSaved"?"status":"alert"}>{t(message)}</p>}
    {data&&(filter===undefined?<Documents data={data} docs={data.documents} writable={writable} disabled={pending||busy}
      save={save} editing={editing} edit={form} linked={changeView}/>:
      <Qualifications product={product} key={filter+String(product)} initial={filter} data={data} writable={writable} disabled={pending||busy}
        save={save} edit={form}/>)}
  </section>;
}

type Props={data:Library;linked:(id:string,product?:boolean)=>void;docs:TechnicalDoc[];writable:boolean;disabled:boolean;save:Save;editing:boolean;edit:(value:boolean)=>void};

function Documents({data,linked,docs,writable,disabled,save,editing,edit}:Props){
  const {t,i18n}=useTranslation();
  const [query,search]=useState("");
  const [kind,choose]=useState("");
  const [archived,archive]=useState(false);
  const [limit,more]=useState(25);
  const [doc,open]=useState<TechnicalDoc>();
  const [operation,mode]=useState<"create"|"replace"|"archive"|"read">("read");
  const {panel,remember}=useListPosition(docs,editing);
  const {jump}=useContext(DeskTools);
  const items=new Map(data.products.map(i=>[i.id,i]));
  const byDoc=new Map<string,Vendor[]>();
  for(const link of data.links){
    const item=items.get(link.item);
    if(!item)continue;
    if(!byDoc.has(link.document))byDoc.set(link.document,[]);
    byDoc.get(link.document)!.push(item);
  }
  const list=docs.filter(d=>(!kind||d.kind===kind)&&
    [reference(d),d.title,d.scope,...(byDoc.get(d.id)??[]).map(i=>i.code+" "+i.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const visible=list.filter(d=>d.archived===archived);
  function show(d?:TechnicalDoc){
    remember();open(d);mode(d?"read":"create");edit(true);
  }
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(await save({...Object.fromEntries(new FormData(e.currentTarget)),operation,id:doc?.id})){
      archive(operation==="archive");choose("");search("");more(25);edit(false);
    }
  }
  const types=<><option value="customer">{t("tech_customer")}</option><option value="standard">{t("tech_standard")}</option></>;
  return <section className="tech-body" ref={panel}>
    {!editing?<><div className="tech-filters">
      <label className="tech-search"><Search size={16}/><input type="search" aria-label={t("search")} placeholder={t("techSearch")+" / "+t("item")}
        value={query} onChange={e=>{search(e.target.value);more(25);}}/></label>
      <select aria-label={t("techKind")} value={kind} onChange={e=>{choose(e.target.value);more(25);}}>
        <option value="">{t("techAll")}</option>{types}
      </select>
    </div>
    <div className="tech-line">
      {[false,true].map(a=><button key={String(a)} aria-pressed={archived===a} onClick={()=>{archive(a);more(25);}}>
        {a&&<Archive size={15}/>}{t(a?"techArchived":"techActive")} <b>{list.filter(d=>d.archived===a).length}</b>
      </button>)}
      {writable&&<button className="tech-add" disabled={disabled} onClick={()=>show()}><FilePlus2 size={16}/>{t("techNew")}</button>}
    </div>
    {!visible.length&&<p className="tech-empty">{t(!docs.length?"techEmpty":"techNoResult")}</p>}
    <div>{visible.slice(0,limit).map(d=><button className="tech-row" key={d.id} onClick={()=>show(d)} disabled={disabled}>
      <span><small>{t("tech_"+d.kind)} · {d.issuer}</small><strong>{d.code} · {d.title}</strong></span>
      <b>{d.edition} &middot; {t("item")} ({byDoc.get(d.id)?.length??0})</b><ChevronRight size={16}/>
    </button>)}</div>
    <More shown={limit} total={visible.length} load={()=>more(n=>n+25)}/></>:<>
    <div className="tech-line"><button disabled={disabled} onClick={()=>edit(false)}><ChevronLeft size={16}/>{t("techBack")}</button></div>
    {doc&&<div className="tech-card">
      <small>{t("tech_"+doc.kind)} · {t(doc.archived?"techArchived":"techActive")}</small>
      <h3>{reference(doc)}</h3><strong>{doc.title}</strong>
      {doc.scope&&<p>{doc.scope}</p>}
      <small>{t("techCreated")} {new Date(doc.created+"T00:00:00").toLocaleDateString(i18n.language)}</small>
      {operation==="read"&&<>
        <strong>{t("linkedItems")} ({byDoc.get(doc.id)?.length??0})</strong>
        {(byDoc.get(doc.id)??[]).map(i=><button key={i.id} onClick={()=>jump({kind:"item",code:i.code},i.archived)}>{i.code} {i.name} <ExternalLink size={15}/></button>)}
        <button onClick={()=>linked(doc.id)}>{t("vendorQual18")}<ChevronRight size={16}/></button>
        <button onClick={()=>linked(doc.id,true)}>{t("productQual18")}<ChevronRight size={16}/></button>
      </>}
      {doc.link.startsWith("https://")&&<a href={doc.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>{t("techOpen")}</a>}
    </div>}
    {operation==="read"?(writable&&!doc?.archived&&<div className="tech-line">
      <button onClick={()=>mode("replace")} disabled={disabled}><History size={16}/>{t("techReplace")}</button>
      <button onClick={()=>mode("archive")} disabled={disabled}><Archive size={16}/>{t("techArchive")}</button>
    </div>):<form onSubmit={submit}>
      {operation==="archive"?<p>{t("techRetire")} {t("qChange")}</p>:<>
        {doc?<p>{t("techInfo")} {t("qChange")}</p>:<>
          <label>{t("techKind")}<select name="kind" defaultValue={kind||"customer"}>{types}</select></label>
          <label>{t("techIssuer")}<input name="issuer" maxLength={120} required/></label>
          <label>{t("techCode")}<input name="code" maxLength={80} required/></label>
        </>}
        <label>{t("techEdition")}<input name="edition" maxLength={40} required/></label>
        <label className="wide">{t("techName")}<input name="title" defaultValue={doc?.title} maxLength={200} required/></label>
        <label className="wide">{t("techScope")}<textarea name="scope" rows={4} defaultValue={doc?.scope} maxLength={1500}/></label>
        <label className="wide">{t("techLink")}<input type="url" pattern="https://.+" placeholder="https://" name="link" maxLength={1000}/></label>
      </>}
      <div className="tech-line wide">
        <button type="button" disabled={disabled} onClick={()=>doc?mode("read"):edit(false)}>{t("cancel")}</button>
        <button type="submit" className="tech-add" disabled={disabled}>{t(operation==="archive"?"techConfirm":"techSave")}</button>
      </div>
    </form>}
    </>}
  </section>;
}
