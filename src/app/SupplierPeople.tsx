import {useContext,useRef} from "react";
import {AnimatePresence,motion,MotionConfig,useReducedMotion} from "framer-motion";
import {Mail,MessagesSquare,Phone,X,ChevronLeft,ChevronRight,UserRound} from "lucide-react";
import {Display} from "./Personal";
import {AddressLookup} from "./AddressLookup";
import "./people.scss";
import {useEffect} from "react";
import dynamic from "next/dynamic";
import {StarButton} from "./DeskTools";
import {Calculator,Truck,Handshake,ShieldCheck,Settings,Wrench,Scale} from "lucide-react";
const SiteMap=dynamic(()=>import("./SiteMap"),{ssr:false});
const icons={finance:Calculator,logistics:Truck,sales:Handshake,quality:ShieldCheck,methods:Settings,technical:Wrench,legal:Scale};
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Users } from "lucide-react";
import type { Details } from "../db/partners";
import type { Supplier } from "../db/supplier-directory";

type Props = {
  organization:string; expectedUser:string; record:Supplier;
  writable:boolean; busy:boolean; lock:(value:boolean)=>void;
};
type Row = Details["locations"][number] | Details["contacts"][number];
type Section = "location" | "contact";

export function SupplierPeople({organization,expectedUser,record,writable,busy,lock}:Props) {
  const {t} = useTranslation();
  const modal=useRef<HTMLDialogElement>(null);
  const reduced=useReducedMotion();
  const animate=useContext(Display).animations&&!reduced;
  const [active,activate]=useState("");
  const [accounting,account]=useState(false);
  const [book,setBook] = useState<Details>();
  const [expanded,expand]=useState(false);
  useEffect(()=>{
    const c=new AbortController();
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
      body:JSON.stringify({action:"partners",organization,expectedUser,code:record.code,revision:record.revision})})
      .then(r=>r.json()).then(r=>{if(!c.signal.aborted&&r.details)setBook(b=>b??r.details);}).catch(()=>{});
    return ()=>c.abort();
  },[organization,expectedUser,record.code,record.revision]);
  useEffect(()=>{
    const dialog=modal.current;
    if(!expanded||!dialog)return;
    dialog.showModal();
    return ()=>dialog.close();
  },[expanded]);
  const [section,show] = useState<Section>("location");
  const [draft,setDraft] = useState<{operation:"create"|"edit"|"archive"|"restore";row?:Row}>();
  const [archived,filter] = useState(false);
  const selected = draft?.row;
  const adding = !!draft;
  const canWrite = writable && !record.archived;
  const rows = (section==="location" ? book?.locations : book?.contacts) ?? [];
  const visible = rows.filter(r=>r.archived===archived);
  const [issue,fail] = useState("");
  const [saved,notify] = useState(false);
  const facilities = section === "location";

  const contacts=book?.contacts.filter(c=>c.archived===archived)??[];
  const index=Math.max(0,contacts.findIndex(c=>c.id===active));
  const person=contacts[index];
  function move(delta:number){
    activate(contacts[(index+delta+contacts.length)%contacts.length].id);
    notify(false);
  }
  function launch(next:Section,accounts=false){
    show(next);account(accounts);expand(true);filter(false);activate("");
    void load(next);
  }
  function close(){
    if(busy||adding&&!window.confirm(t("discard18")))return;
    expand(false);setDraft(undefined);fail("");notify(false);
  }
  useEffect(()=>{if(modal.current)modal.current.scrollTop=0;},[draft,active]);
  async function load(next:Section, form?:HTMLFormElement) {
    if (busy) return;
    lock(true);
    fail("");
    notify(false);
    try {
      const change = form ? {...Object.fromEntries(new FormData(form)),kind:next,
        operation:draft?.operation,id:selected?.id,revision:selected?.revision} : undefined;
      const response = await fetch("/api/account", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"partners",organization,expectedUser,
          code:record.code,revision:record.revision,change}),
      });
      const result = await response.json();
      if (!response.ok || !result.details) {
        if (response.status === 401 || response.status === 403 || result.issue === "supplierConflict") {
          setBook(undefined);
          setDraft(undefined);
        }
        fail(result.issue || "orgUnavailable");
        return;
      }
      setBook(result.details);
      if(result.details.savedId)activate(result.details.savedId);
      show(next);
      if (!form) filter(false);
      else if (draft?.operation==="restore") filter(false);
      setDraft(undefined);
      notify(Boolean(form));
    } catch { fail("orgUnavailable"); }
    finally { lock(false); }
  }
  function controls(row:Row) {
    if (!canWrite || adding) return null;
    function open(operation:"edit"|"archive"|"restore") {
      setDraft({operation,row});
      notify(false);
      fail("");
    }
    return <div className="entry-actions">
      {!row.archived && <button disabled={busy} onClick={()=>open("edit")}>{t("editEntry")}</button>}
      <button disabled={busy} onClick={()=>open(row.archived?"restore":"archive")}>
        {t(row.archived?"restoreSup":"archiveSup")}
      </button>
    </div>;
  }
  const input = (key:string,label:string,max:number,required=false,type="text") =>
    <motion.label>{t(label)}{required && " *"}<motion.input whileFocus={animate?{scale:1.01}:undefined} name={key} autoComplete={({postcode:"postal-code",city:"address-level2",address:"street-address",country:"country-name"} as Record<string,string>)[key]} readOnly={key==="code" && !!selected}
      defaultValue={String(selected ? Object.entries(selected).find(([name])=>name===key)?.[1] ?? "" : "")}
      maxLength={max} required={required} type={type}/></motion.label>;
  return <section className="people" aria-busy={busy}>
    <div className="supplier-title18">
      {book?.locations.some(l=>!l.archived)&&<SiteMap locations={book.locations}/>}
      <h2>{record.name} <StarButton kind="supplier" code={record.code}/></h2>
    </div>
    <div className="supplier-filters">
      {(["location","contact"] as const).map(key=>
        <button key={key} disabled={busy || adding} aria-pressed={expanded && section===key}
          onClick={()=>launch(key)}>
          {key==="location" ? <Building2 size={16}/> : <Users size={16}/>}
          {t(key==="location"?"facilityList":"contactList")}
          {book && <b>{key==="location"?book.locations.length:book.contacts.length}</b>}
        </button>)}
      <button disabled={busy} onClick={()=>launch("location",true)}><Calculator size={16}/>{t("accounts18")}</button>
    </div>
    {expanded&&<dialog className="people-window" ref={modal} aria-labelledby="people-title" onCancel={e=>{e.preventDefault();close();}}
      onKeyDown={e=>{if(adding||facilities||!contacts.length||e.target instanceof HTMLSelectElement)return;
        if(e.key==="ArrowLeft")move(-1);
        if(e.key==="ArrowRight")move(1);}}>
      <div className="person-top"><div><small>{record.name}</small>
        <h2 id="people-title">{t(accounting?"accounts18":facilities?"facilityList":"contactList")}</h2></div>
        <button type="button" disabled={busy} onClick={close} aria-label={t("close")}><X size={18}/></button>
      </div>
      <MotionConfig reducedMotion={animate?"never":"always"} transition={{duration:animate ? 0.2 : 0}}>
    {issue && <strong role="alert">{t(issue)}</strong>}
    {saved && <small role="status">{t("entrySaved")}</small>}
    {busy&&!book&&<progress/>}
    {book && expanded && <>
      {!adding&&<div className="entry-actions">
        {[false,true].map(value=><button key={String(value)} disabled={busy || adding}
          aria-pressed={archived===value} onClick={()=>{filter(value);fail("");notify(false);}}>
          {t(value?"archivedSup":"activeSup")} · {rows.filter(r=>r.archived===value).length}
        </button>)}
      </div>}
      {canWrite && (adding ?
        <motion.form initial={animate?{opacity:0,y:8}:false} animate={{opacity:1,y:0}} onSubmit={e=>{e.preventDefault();void load(section,e.currentTarget);}}>
          {draft.operation==="archive" || draft.operation==="restore" ?
            <strong>{t(draft.operation==="archive"?"archiveEntry":"restoreEntry")} · {selected?.name}</strong> : <>
          {facilities && input("code","facilityCode",80,true)}
          {input("name",facilities?"facilityName":"personName",200,true)}
          {facilities ? <>
            <AddressLookup/>
            {book.locations.some(l=>!l.archived)&&<label>{t("copy18")}<select defaultValue="" onChange={e=>{
              const src=book.locations.find(l=>l.id===e.target.value);
              if(src)for(const k of ["address","postcode","city","country","latitude","longitude"] as const){
                const input=e.target.form?.elements.namedItem(k) as HTMLInputElement;
                if(input)input.value=src[k]??"";
              }
            }}><option value="">—</option>{book.locations.filter(l=>!l.archived).map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
            {input("postcode","field_postcode",20)}
            {input("address","facilityAddress",300)}
            {input("city","facilityCity",120)}
            {input("country","facilityCountry",100)}
            {input("latitude","latitude18",24)}
            {input("longitude","longitude18",24)}
            <h3 className="wide">{t("accounts18")}</h3>
            {input("siren","field_siren",20)}
            {input("siret","field_siret",24)}
            {input("vat","field_vat",40)}
            {input("account","accountCode18",80)}
            {input("terms","field_terms",120)}
            <small className="wide">{t("siretHelp18")}</small>
          </> : <>
            <label>{t("personScope")}
              <select name="location" defaultValue={selected && "location" in selected ? selected.location ?? "" : ""}>
                <option value="">{t("allFacilities")}</option>
                {book.locations.filter(l=>!l.archived).map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}
              </select>
            </label>
            <fieldset className="wide roles18"><legend>{t("function18")}</legend>
              {Object.entries({none:UserRound,...icons}).map(([key,Icon])=>{
                const value=key==="none"?"":key;
                return <label key={key}><input type="radio" name="icon" value={value}
                  defaultChecked={value===(selected&&"icon" in selected?selected.icon??"":"")}/>
                  <Icon size={18}/>{t("job18_"+key)}</label>;
              })}
            </fieldset>
            {input("postcode","field_postcode",20)}
            {input("job","personJob",120)}
            {input("email","personMail",254,false,"email")}
            {input("phone","personPhone",50,false,"tel")}
          </>}
          </>}
          <button disabled={busy} className="primary" type="submit">
            {t(draft.operation==="archive"?"archiveSup":draft.operation==="restore"?"restoreSup":"saveEntry")}
          </button>
          <button disabled={busy} type="button" onClick={()=>{setDraft(undefined);fail("");}}>{t("cancel")}</button>
        </motion.form> :
        !archived && <button disabled={busy} className="primary" onClick={()=>{setDraft({operation:"create"});notify(false);fail("");}}>
          {t(facilities?"addFacility":"addPerson")}
        </button>)}
      {!adding&&(facilities ? book.locations.filter(l=>l.archived===archived).map(l=><div className="people-card" key={l.id}>
        <strong>{l.code} · {l.name}</strong>
        <span>{[l.address,l.postcode,l.city,l.country].filter(Boolean).join(", ")}</span>
        <details open={accounting||undefined}><summary>{t("accounts18")}</summary>
          {(["siren","siret","vat","account","terms"] as const).map(k=><div className="ledger18" key={k}>
            <small>{t(k==="account"?"accountCode18":"field_"+k)}</small><b>{l[k]||"\u2014"}</b></div>)}
        </details>
        {controls(l)}
      </div>) : person&&<>
        <AnimatePresence mode="wait">
          <motion.div key={person.id+"-"+person.revision} className="person-slide"
            initial={animate?{opacity:0,x:20,scale:.97}:false} animate={{opacity:1,x:0,scale:1}}
            exit={animate?{opacity:0,x:-20}:undefined} drag={contacts.length>1&&animate?"x":false}
            dragConstraints={{left:0,right:0}} dragElastic={.25}
            onDragEnd={(_,info)=>{if(Math.abs(info.offset.x)>45)move(info.offset.x<0?1:-1);}}>
            <ContactCard contact={person} company={record.name} site={book.locations.find(l=>l.id===person.location)}/>
            {controls(person)}
          </motion.div>
        </AnimatePresence>
        {contacts.length>1&&<div className="turn18"><button aria-label={t("prev18")} onClick={()=>move(-1)}><ChevronLeft/></button>
          <select aria-label={t("contactList")} value={person.id} onChange={e=>{activate(e.target.value);notify(false);}}>
            {contacts.map((c,i)=><option value={c.id} key={c.id}>{i+1} / {contacts.length} · {c.name}</option>)}
          </select><button aria-label={t("next")} onClick={()=>move(1)}><ChevronRight/></button></div>}
      </>)}
      {!adding && !visible.length &&
        <p>{t(archived?"noArchivedEntry":facilities?"emptyFacilities":"emptyPeople")}</p>}
    </>}
    </MotionConfig>
    </dialog>}
  </section>;
}

function ContactCard({contact:c,company,site}:{contact:Details["contacts"][number];company:string;site?:Details["locations"][number]}){
  const {t}=useTranslation();
  const Icon=icons[c.icon as keyof typeof icons]??UserRound;
  const email=c.email&&encodeURIComponent(c.email).replace("%40","@");
  const phone=c.phone?.replace(/[^+0-9]/g,"");
  return <div className="business18">
    <small>{company}</small>
    <div><Icon size={32}/><div><h3>{c.name}</h3><span>{[c.job,c.icon&&t("job18_"+c.icon)].filter(Boolean).join(" · ")}</span></div></div>
    <p>{site?[site.name,site.address,c.postcode||site.postcode,site.city,site.country].filter(Boolean).join(" · "):[t("allFacilities"),c.postcode].filter(Boolean).join(" · ")}</p>
    {c.email&&<span>{c.email}</span>}{c.phone&&<span>{c.phone}</span>}
    {!c.archived&&<div className="channels18">
      {email&&<><a href={"mailto:"+email}><Mail size={15}/>{t("personMail")}</a>
        <a target="_blank" rel="noopener noreferrer" href={"https://teams.microsoft.com/l/chat/0/0?users="+email}><MessagesSquare size={15}/>Teams</a></>}
      {phone&&<a href={"tel:"+phone}><Phone size={15}/>{t("call18")}</a>}
    </div>}
  </div>;
}
