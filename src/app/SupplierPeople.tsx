import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Users } from "lucide-react";
import type { Details } from "../db/partners";
import type { Supplier } from "../db/supplier-directory";

type Props = {
  organization:string; expectedUser:string; record:Supplier;
  writable:boolean; busy:boolean; lock:(value:boolean)=>void;
};
type Section = "location" | "contact";

export function SupplierPeople({organization,expectedUser,record,writable,busy,lock}:Props) {
  const {t} = useTranslation();
  const [book,setBook] = useState<Details>();
  const [section,show] = useState<Section>("location");
  const [adding,add] = useState(false);
  const [issue,fail] = useState("");
  const [saved,notify] = useState(false);
  const facilities = section === "location";

  async function load(next:Section, form?:HTMLFormElement) {
    if (busy) return;
    lock(true);
    fail("");
    notify(false);
    try {
      const change = form ? {...Object.fromEntries(new FormData(form)),kind:next} : undefined;
      const response = await fetch("/api/account", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"partners",organization,expectedUser,
          code:record.code,revision:record.revision,change}),
      });
      const result = await response.json();
      if (!response.ok || !result.details) {
        if (response.status === 401 || response.status === 403 || result.issue === "supplierConflict") {
          setBook(undefined);
          add(false);
        }
        fail(result.issue || "orgUnavailable");
        return;
      }
      setBook(result.details);
      show(next);
      add(false);
      notify(Boolean(form));
    } catch { fail("orgUnavailable"); }
    finally { lock(false); }
  }
  const input = (key:string,label:string,max:number,required=false,type="text") =>
    <label>{t(label)}{required && " *"}<input name={key} maxLength={max} required={required} type={type}/></label>;
  return <section className="people">
    <div className="supplier-filters">
      {(["location","contact"] as const).map(key=>
        <button key={key} disabled={busy || adding} aria-pressed={!!book && section===key}
          onClick={()=>load(key)}>
          {key==="location" ? <Building2 size={16}/> : <Users size={16}/>}
          {t(key==="location"?"facilityList":"contactList")}
          {book && <b>{key==="location"?book.locations.length:book.contacts.length}</b>}
        </button>)}
    </div>
    {issue && <strong role="alert">{t(issue)}</strong>}
    {saved && <small role="status">{t("entrySaved")}</small>}
    {book && <>
      {writable && !record.archived && (adding ?
        <form onSubmit={e=>{e.preventDefault();void load(section,e.currentTarget);}}>
          {facilities && input("code","facilityCode",80,true)}
          {input("name",facilities?"facilityName":"personName",200,true)}
          {facilities ? <>
            {input("address","facilityAddress",300)}
            {input("city","facilityCity",120)}
            {input("country","facilityCountry",100)}
          </> : <>
            <label>{t("personScope")}
              <select name="location" defaultValue="">
                <option value="">{t("allFacilities")}</option>
                {book.locations.map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}
              </select>
            </label>
            {input("job","personJob",120)}
            {input("email","personMail",254,false,"email")}
            {input("phone","personPhone",50,false,"tel")}
          </>}
          <button disabled={busy} className="primary" type="submit">{t("saveEntry")}</button>
          <button disabled={busy} type="button" onClick={()=>{add(false);fail("");}}>{t("cancel")}</button>
        </form> :
        <button disabled={busy} className="primary" onClick={()=>{add(true);notify(false);fail("");}}>
          {t(facilities?"addFacility":"addPerson")}
        </button>)}
      {facilities ? book.locations.map(l=><div className="people-card" key={l.id}>
        <strong>{l.code} · {l.name}</strong>
        <span>{[l.address,l.city,l.country].filter(Boolean).join(", ")}</span>
      </div>) : book.contacts.map(c=>{
        const site = book.locations.find(l=>l.id===c.location);
        return <div className="people-card" key={c.id}>
          <small>{site ? site.code+" · "+site.name : t("allFacilities")}</small>
          <strong>{c.name}{c.job && " · "+c.job}</strong>
          <span>{[c.email,c.phone].filter(Boolean).join(" · ")}</span>
        </div>;
      })}
      {!adding && !(facilities ? book.locations : book.contacts).length &&
        <p>{t(facilities?"emptyFacilities":"emptyPeople")}</p>}
    </>}
  </section>;
}
