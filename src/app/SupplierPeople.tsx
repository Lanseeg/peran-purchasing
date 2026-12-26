import {Loading} from "./Loading";
import {teamsLink,teamsMode,type TeamsMode} from "./teams-link";
import {Pencil} from "lucide-react";
import {phonesOf} from "./phone-numbers";
import {WindowTask,minimizeWindow} from "./WindowTask";
import {createPortal} from "react-dom";
import {Minus} from "lucide-react";
import {DeskTools} from "./DeskTools";
import {PhoneField} from "./PhoneField";
import {useContext,useRef} from "react";
import {AnimatePresence,motion,MotionConfig,useReducedMotion} from "framer-motion";
import {Mail,MessagesSquare,Phone,X,ChevronUp,ChevronDown,Plus,UserRound} from "lucide-react";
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
  onEdit?:()=>void;
  organization:string; expectedUser:string; record:Supplier;
  writable:boolean; busy:boolean; lock:(value:boolean)=>void;
};
type Row = Details["locations"][number] | Details["contacts"][number];
type Section = "location" | "contact";

export function SupplierPeople(props:Props){
  const {record,busy,organization,expectedUser}=props;
  const {t}=useTranslation();
  const [book,setBook]=useState<Details>();
  const [front,raise]=useState("");
  useEffect(()=>{
    const c=new AbortController();
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
      body:JSON.stringify({action:"partners",organization,expectedUser,code:record.code,revision:record.revision})})
      .then(r=>r.json()).then(r=>{if(!c.signal.aborted&&r.details)setBook(b=>b??r.details);}).catch(()=>{});
    return ()=>c.abort();
  },[organization,expectedUser,record.code,record.revision]);
  return <section className="people" aria-busy={busy}>
    <div className="supplier-title18">
      {book?.locations.some(l=>!l.archived)&&<SiteMap locations={book.locations}/>}
      <h2>{record.name} <span>{props.onEdit&&props.writable&&!record.archived&&<button type="button" disabled={busy} onClick={props.onEdit} title={t("renameSup")} aria-label={t("renameSup")}><Pencil size={16}/></button>} <StarButton kind="supplier" code={record.code}/></span></h2>
    </div>
    {phonesOf(record).map((phone,i)=><a key={i} className="call18" href={"tel:"+phone.replace(/[^+0-9]/g,"")}><Phone size={15}/>{phone}</a>)}
    <small>{record.code} {"\u00b7"} {t(record.archived?"archivedSup":"activeSup")}</small>
    <div className="supplier-filters">
      {(["location","contact","accounting"] as const).map(kind=>
        <PeopleWindow key={kind} {...props} kind={kind} book={book} setBook={setBook} front={front===kind} raise={()=>raise(kind)}/>)}
    </div>
  </section>;
}

function PeopleWindow({organization,expectedUser,record,writable,busy,lock,kind,book,setBook,front,raise}:Props&{
  kind:Section|"accounting";book?:Details;setBook:(value?:Details)=>void;front:boolean;raise:()=>void;
}){
  const {layer,taskbar}=useContext(DeskTools);
  const [minimized,minimize]=useState(false);
  const accounting=kind==="accounting";
  const section=kind==="contact"?"contact":"location";
  const Icon=accounting?Calculator:section==="contact"?Users:Building2;
  const {t} = useTranslation();
  const modal=useRef<HTMLDialogElement>(null);
  const reduced=useReducedMotion();
  const animate=useContext(Display).animations&&!reduced;
  const [active,activate]=useState("");
  const [expanded,expand]=useState(false);
  const label=t(accounting?"accounts18":section==="location"?"facilityList":"contactList");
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

  const [role,pickRole]=useState("");
  const [direction,turn]=useState(1);
  const lastWheel=useRef(0);
  const drag=useRef<{x:number;y:number} | null>(null);
  const people=book?.contacts.filter(c=>c.archived===archived)??[];
  const contacts=people.filter(c=>!role||(c.icon||"none")===role);
  useEffect(()=>{
    const dialog=modal.current;
    if(!dialog||!expanded||minimized)return;
    const clamp=()=>{
      if(!dialog.style.left)return;
      const rect=dialog.getBoundingClientRect();
      dialog.style.left=Math.max(0,Math.min(innerWidth-rect.width,rect.x))+"px";
      dialog.style.top=Math.max(0,Math.min(innerHeight-rect.height,rect.y))+"px";
    };
    clamp();
    const observer=new ResizeObserver(clamp);
    observer.observe(dialog);
    window.addEventListener("resize",clamp);
    return ()=>{observer.disconnect();window.removeEventListener("resize",clamp);};
  },[expanded,minimized,layer]);
  const index=Math.max(0,contacts.findIndex(c=>c.id===active));
  const person=contacts[index];
  function move(delta:number){
    turn(delta);
    activate(contacts[(index+delta+contacts.length)%contacts.length].id);
    notify(false);
  }
  function launch(){
    raise();minimize(false);
    if(!expanded){
      expand(true);filter(false);activate("");pickRole("");
      void load(section);
    }
    requestAnimationFrame(()=>modal.current?.focus({preventScroll:true}));
  }
  function close(){
    if(busy||adding&&!window.confirm(t("discard18")))return;
    expand(false);setDraft(undefined);fail("");notify(false);
  }
  useEffect(()=>{if(modal.current)modal.current.scrollTop=0;},[draft,active]);
  useEffect(()=>{if(issue)modal.current?.querySelector<HTMLElement>('[role="alert"]')?.scrollIntoView({block:"nearest"});},[issue]);
  async function load(next:Section, form?:HTMLFormElement) {
    if (busy) return;
    lock(true);
    fail("");
    notify(false);
    try {
      const fields=form?new FormData(form):undefined;
      if(fields&&next==="contact"&&fields.has("teamsMode")){
        const mode=fields.get("teamsMode") as TeamsMode;
        const email=String(fields.get("email")??"");
        try{
          const address=mode==="link"?fields.get("teams"):email;
          if(mode!=="link"&&!email.trim())throw Error("INVALID_TEAMS");
          fields.set("teams",teamsLink(address,mode)??"");
          fields.delete("teamsMode");
        }catch{fail("invalidTeams");form?.querySelector<HTMLElement>(mode==="link"?'[name="teams"]':'[name="email"]')?.focus();return;}
      }
      const phones=fields?.getAll("phone").map(String).filter(Boolean)??[];
      const change = fields ? {...Object.fromEntries(fields),kind:next,
        ...(next==="contact"?{phone:phones[0]??"",extraPhones:phones.length>1||selected&&"phone" in selected&&selected.extraPhones?.length?phones.slice(1):undefined}:{}),
        operation:draft?.operation,id:selected?.id,revision:selected?.revision} : undefined;
      const response = await fetch("/api/account", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"partners",organization,expectedUser,
          code:record.code,revision:record.revision,change}),
      });
      const result = await response.json();
      if (!response.ok || !result.details) {
        if(response.status===401||response.status===403){
          if(!form)setBook(undefined);
          fail(response.status===401?"authUnverified":"contactAccess");
        }else fail(result.issue||"orgUnavailable");
        return;
      }
      pickRole("");setBook(result.details);
      if(result.details.savedId)activate(result.details.savedId);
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
  return <>
    <button disabled={busy} aria-pressed={expanded&&!minimized} onClick={launch}>
      <Icon size={16}/>{label}{book&&!accounting&&<b>{rows.length}</b>}
    </button>
    {expanded&&minimized&&taskbar&&createPortal(<WindowTask Icon={Icon} title={label+" \u00b7 "+record.name} restore={launch}/>,taskbar)}
    {expanded&&layer&&createPortal(<div className="supplier-detail"><div className="people">
    <dialog open={!minimized} className="people-window" ref={modal} aria-label={label} tabIndex={-1}
      style={{zIndex:front?31:30}} onFocus={raise} onPointerDown={raise}
      onWheel={e=>{
        if(adding||facilities||contacts.length<2||e.ctrlKey||Math.abs(e.deltaY)<3||e.target instanceof HTMLSelectElement)return;
        const el=e.currentTarget;
        if(e.deltaY<0?el.scrollTop>1:el.scrollHeight-el.scrollTop-el.clientHeight>1)return;
        const now=Date.now();
        if(now-lastWheel.current>420){move(Math.sign(e.deltaY));lastWheel.current=now;}
      }}
      onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();close();return;}if(adding||facilities||!contacts.length||e.target instanceof HTMLSelectElement)return;
        if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();move(-1);}
        if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();move(1);}}}>
      <div className="person-top"
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0||(e.target as Element).closest("button"))return;
          const rect=modal.current!.getBoundingClientRect();
          drag.current={x:e.clientX-rect.x,y:e.clientY-rect.y};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onLostPointerCapture={()=>{drag.current=null;}}
        onPointerMove={e=>{
          const el=modal.current;
          if(!el||!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
          el.style.margin="0";
          el.style.inset="auto";
          el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,e.clientX-drag.current.x))+"px";
          el.style.top=Math.max(0,Math.min(innerHeight-el.offsetHeight,e.clientY-drag.current.y))+"px";
        }}>
        {!facilities&&canWrite&&!adding&&!archived&&<button className="add-contact18" title={t("addPerson")} aria-label={t("addPerson")} disabled={busy}
          onClick={()=>{setDraft({operation:"create"});notify(false);fail("");}}><Plus size={18}/></button>}
        <div><small>{record.name}</small>
        <h2>{label}</h2></div>
        <button type="button" title={t("min")} aria-label={t("min")} onClick={()=>void minimizeWindow(modal.current,animate,()=>minimize(true))}><Minus size={17}/></button>
        <button type="button" disabled={busy} onClick={close} aria-label={t("close")}><X size={18}/></button>
      </div>
      <MotionConfig reducedMotion={animate?"never":"always"} transition={{duration:animate ? 0.2 : 0}}>
    {issue && <strong role="alert">{t(issue)} {!adding&&<button disabled={busy} onClick={()=>load(section)}>{t("refreshData")}</button>}</strong>}
    {saved && <small role="status">{t("entrySaved")}</small>}
    {busy&&<Loading compact={!!book}/> }
    {book && expanded && <>
      {!adding&&<div className="entry-actions">
        {[false,true].map(value=><button key={String(value)} disabled={busy || adding}
          aria-pressed={archived===value} onClick={()=>{pickRole("");filter(value);fail("");notify(false);}}>
          {t(value?"archivedSup":"activeSup")} · {rows.filter(r=>r.archived===value).length}
        </button>)}
      </div>}
      {canWrite && (adding ?
        <motion.form onInput={e=>{
          const target=e.target as HTMLInputElement;
          if(issue==="invalidTeams")fail("");
          if(facilities&&["address","city","postcode","country"].includes(target.name)){
            for(const k of ["latitude","longitude"])(e.currentTarget.elements.namedItem(k) as HTMLInputElement).value="";
          }
        }} initial={animate?{opacity:0,y:8}:false} animate={{opacity:1,y:0}} onSubmit={e=>{e.preventDefault();void load(section,e.currentTarget);}}>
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
            <input type="hidden" name="latitude" defaultValue={selected&&"latitude" in selected?selected.latitude??"":""}/>
            <input type="hidden" name="longitude" defaultValue={selected&&"longitude" in selected?selected.longitude??"":""}/>
            <small className="wide">{t("geo18")}</small>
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
            <PhoneField values={phonesOf(selected&&"phone" in selected?selected:undefined)}/>
            <TeamsField value={selected&&"teams" in selected?selected.teams??"":""}/>
          </>}
          </>}
          <button disabled={busy} className="primary" type="submit">
            {t(draft.operation==="archive"?"archiveSup":draft.operation==="restore"?"restoreSup":"saveEntry")}
          </button>
          <button disabled={busy} type="button" onClick={()=>{setDraft(undefined);fail("");}}>{t("cancel")}</button>
        </motion.form> :
        facilities&&!archived && <button disabled={busy} className="primary" onClick={()=>{setDraft({operation:"create"});notify(false);fail("");}}>
          {t("addFacility")}
        </button>)}
      {!adding&&!facilities&&people.length>0&&<div className="symbols18">
        {Object.entries({none:UserRound,...icons}).map(([key,Icon])=>{
          const count=people.filter(c=>(c.icon||"none")===key).length;
          return count>0&&<button key={key} aria-pressed={key===role} title={t("job18_"+key)} aria-label={t("job18_"+key)}
            onClick={()=>{pickRole(role===key?"":key);activate("");notify(false);}}><Icon size={17}/>{count}</button>;
        })}
      </div>}
      {!adding&&(facilities ? book.locations.filter(l=>l.archived===archived).map(l=><div className="people-card" key={l.id}>
        <strong>{l.code} · {l.name}</strong>
        <span>{[l.address,l.postcode,l.city,l.country].filter(Boolean).join(", ")}</span>
        <details open={accounting||undefined}><summary>{t("accounts18")}</summary>
          {(["siren","siret","vat","account","terms"] as const).map(k=><div className="ledger18" key={k}>
            <small>{t(k==="account"?"accountCode18":"field_"+k)}</small><b>{l[k]||"\u2014"}</b></div>)}
        </details>
        {controls(l)}
      </div>) : person&&<>
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div key={person.id+"-"+person.revision} className="person-slide"
            custom={direction} variants={{in:(d:number)=>({opacity:0,y:d*32,scale:.98}),out:(d:number)=>({opacity:0,y:-d*32})}}
            initial={animate?"in":false} animate={{opacity:1,y:0,scale:1}}
            exit={animate?"out":undefined} drag={contacts.length>1?"y":false}
            dragConstraints={{top:0,bottom:0}} dragElastic={animate ? .2 : 0}
            onDragEnd={(_,info)=>{if(Math.abs(info.offset.y)>45)move(info.offset.y<0?1:-1);}}>
            <ContactCard contact={person} company={record.name} site={book.locations.find(l=>l.id===person.location)}/>
            {controls(person)}
          </motion.div>
        </AnimatePresence>
        {contacts.length>1&&<div className="turn18"><button aria-label={t("prev18")} onClick={()=>move(-1)}><ChevronUp/></button>
          <select aria-label={t("contactList")} value={person.id} onChange={e=>{activate(e.target.value);notify(false);}}>
            {contacts.map((c,i)=><option value={c.id} key={c.id}>{i+1} / {contacts.length} · {c.name}</option>)}
          </select><button aria-label={t("next")} onClick={()=>move(1)}><ChevronDown/></button></div>}
      </>)}
      {!adding && !visible.length &&
        <p>{t(archived?"noArchivedEntry":facilities?"emptyFacilities":"emptyPeople")}</p>}
    </>}
    </MotionConfig>
    </dialog></div></div>,layer)}
  </>;
}

function TeamsField({value}:{value:string}){
  const {t}=useTranslation();
  const [mode,choose]=useState<TeamsMode>("link");
  return <div className="wide teams-field">
    <label>{t("teams18")}<select name="teamsMode" value={mode} onChange={e=>choose(e.target.value as TeamsMode)}>
      {(["link","chat","audio","video"] as const).map(k=><option key={k} value={k}>{t("teams_"+k)}</option>)}
    </select></label>
    <input hidden={mode!=="link"} disabled={mode!=="link"} name="teams" aria-label={t("teams_link")} placeholder="https://teams.microsoft.com/..." defaultValue={value}/>
    <small>{t(mode==="link"?"teamsHint":"teamsEmail")}</small>
  </div>;
}

function ContactCard({contact:c,company,site}:{contact:Details["contacts"][number];company:string;site?:Details["locations"][number]}){
  const {t}=useTranslation();
  const Icon=icons[c.icon as keyof typeof icons]??UserRound;
  const email=c.email&&encodeURIComponent(c.email).replace("%40","@");
  const phones=phonesOf(c);
  return <div className="business18">
    <small>{company}</small>
    <div><Icon size={32}/><div><h3>{c.name}</h3><span>{[c.job,c.icon&&t("job18_"+c.icon)].filter(Boolean).join(" · ")}</span></div></div>
    <p>{site?[site.name,site.address,c.postcode||site.postcode,site.city,site.country].filter(Boolean).join(" · "):[t("allFacilities"),c.postcode].filter(Boolean).join(" · ")}</p>
    {c.email&&<span>{c.email}</span>}{phones.map((n,i)=><span key={i}>{n}</span>)}
    {!c.archived&&<div className="channels18">
      {email&&<a href={"mailto:"+email}><Mail size={15}/>{t("personMail")}</a>}
      {(c.teams||email)&&<a target="_blank" rel="noopener noreferrer" href={c.teams||"https://teams.microsoft.com/l/chat/0/0?users="+email}><MessagesSquare size={15}/>{c.teams&&teamsMode(c.teams)!=="link"?t("teams_"+teamsMode(c.teams)):"Teams"}</a>}
      {phones.map((n,i)=><a key={i} title={n} href={"tel:"+n.replace(/[^+0-9]/g,"")}><Phone size={15}/>{t("call18")}{phones.length>1?" "+(i+1):""}</a>)}
    </div>}
  </div>;
}
