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
  const [book,setBook] = useState<Details>();
  const [expanded,expand]=useState(false);
  useEffect(()=>{
    const c=new AbortController();
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
      body:JSON.stringify({action:"partners",organization,expectedUser,code:record.code,revision:record.revision})})
      .then(r=>r.json()).then(r=>{if(!c.signal.aborted&&r.details)setBook(b=>b??r.details);}).catch(()=>{});
    return ()=>c.abort();
  },[organization,expectedUser,record.code,record.revision]);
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
    <label>{t(label)}{required && " *"}<input name={key} autoComplete={({postcode:"postal-code",city:"address-level2",address:"street-address",country:"country-name"} as Record<string,string>)[key]} readOnly={key==="code" && !!selected}
      defaultValue={String(selected ? Object.entries(selected).find(([name])=>name===key)?.[1] ?? "" : "")}
      maxLength={max} required={required} type={type}/></label>;
  return <section className="people" aria-busy={busy}>
    <div className="supplier-title18">
      {book?.locations.some(l=>!l.archived)&&<SiteMap locations={book.locations}/>}
      <h2>{record.name} <StarButton kind="supplier" code={record.code}/></h2>
    </div>
    <div className="supplier-filters">
      {(["location","contact"] as const).map(key=>
        <button key={key} disabled={busy || adding} aria-pressed={expanded && section===key}
          onClick={()=>{if(expanded&&section===key)expand(false);else{expand(true);void load(key);}}}>
          {key==="location" ? <Building2 size={16}/> : <Users size={16}/>}
          {t(key==="location"?"facilityList":"contactList")}
          {book && <b>{key==="location"?book.locations.length:book.contacts.length}</b>}
        </button>)}
    </div>
    {issue && <strong role="alert">{t(issue)}</strong>}
    {saved && <small role="status">{t("entrySaved")}</small>}
    {book && expanded && <>
      <div className="entry-actions">
        {[false,true].map(value=><button key={String(value)} disabled={busy || adding}
          aria-pressed={archived===value} onClick={()=>{filter(value);fail("");notify(false);}}>
          {t(value?"archivedSup":"activeSup")} · {rows.filter(r=>r.archived===value).length}
        </button>)}
      </div>
      {canWrite && (adding ?
        <form onSubmit={e=>{e.preventDefault();void load(section,e.currentTarget);}}>
          {draft.operation==="archive" || draft.operation==="restore" ?
            <strong>{t(draft.operation==="archive"?"archiveEntry":"restoreEntry")} · {selected?.name}</strong> : <>
          {facilities && input("code","facilityCode",80,true)}
          {input("name",facilities?"facilityName":"personName",200,true)}
          {facilities ? <>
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
          </> : <>
            <label>{t("personScope")}
              <select name="location" defaultValue={selected && "location" in selected ? selected.location ?? "" : ""}>
                <option value="">{t("allFacilities")}</option>
                {book.locations.filter(l=>!l.archived).map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}
              </select>
            </label>
            <label>{t("function18")}<select name="icon" defaultValue={selected&&"icon" in selected?selected.icon??"":""}>
              <option value="">—</option>{Object.keys(icons).map(k=><option key={k} value={k}>{t("job18_"+k)}</option>)}
            </select></label>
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
        </form> :
        !archived && <button disabled={busy} className="primary" onClick={()=>{setDraft({operation:"create"});notify(false);fail("");}}>
          {t(facilities?"addFacility":"addPerson")}
        </button>)}
      {facilities ? book.locations.filter(l=>l.archived===archived).map(l=><div className="people-card" key={l.id}>
        <strong>{l.code} · {l.name}</strong>
        <span>{[l.address,l.postcode,l.city,l.country].filter(Boolean).join(", ")}</span>
        {controls(l)}
      </div>) : book.contacts.filter(c=>c.archived===archived).map(c=>{
        const Icon=icons[c.icon as keyof typeof icons];
        const site = book.locations.find(l=>l.id===c.location);
        return <div className="people-card" key={c.id}>
          <small>{site ? site.code+" · "+site.name : t("allFacilities")}</small>
          <strong>{Icon&&<Icon size={16} aria-label={t("job18_"+c.icon)}/>} {c.name}{c.job && " · "+c.job}</strong>
          <span>{[c.email,c.phone,c.postcode||site?.postcode].filter(Boolean).join(" · ")}</span>
          {controls(c)}
        </div>;
      })}
      {!adding && !visible.length &&
        <p>{t(archived?"noArchivedEntry":facilities?"emptyFacilities":"emptyPeople")}</p>}
    </>}
  </section>;
}
