import {useSettingsConfirm} from "./SettingsConfirm";
import {Archive,ArchiveRestore,Pencil,Plus,MapPin} from "lucide-react";
import {motion} from "framer-motion";
import dynamic from "next/dynamic";
const DirectoryChart=dynamic(()=>import("./DirectoryChart"),{ssr:false});
import {Loading} from "./Loading";
import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {AddressLookup} from "./AddressLookup";
import {siteFields,type Plant,roles,type Member,type AdminChange} from "../db/administration";

type Props={handover?:boolean;organization:string;actor:string;busy:boolean;refresh:(id?:string)=>Promise<unknown>};
export function Administration({handover,organization,actor,busy,refresh}:Props){
  const {t}=useTranslation();
  const [team,set]=useState<{name:string;sites:Plant[];members:Member[];families:{id:string;name:string}[];scopes:{family_id:string|null;user_id:string}[]}>();
  const [family,chooseFamily]=useState("");
  const assigned=team?.scopes.filter(s=>s.family_id===(family||null)).map(s=>s.user_id)??[];
  const previous=assigned.join();
  const [archived,archive]=useState(false);
  const [editing,edit]=useState(false);
  const cards=team?.sites.filter(p=>!!p.archived===archived)??[];
  const [site,pick]=useState("");
  const record=team?.sites.find(s=>s.id===site);
  const [pending,wait]=useState(false);
  const [issue,fail]=useState("");
  const [saved,done]=useState(false);
  const [query,search]=useState("");
  const active=useRef<AbortController|null>(null);
  const disabled=pending||busy;
  async function load(change?:AdminChange){
    if(active.current)return;
    const c=new AbortController();active.current=c;
    wait(true);fail("");done(false);
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)]),
        body:JSON.stringify({action:"administration",organization,expectedUser:actor,change})});
      const data=await response.json();
      if(c.signal.aborted)return;
      if(!response.ok){
        if(response.status===403)set(undefined);
        fail(["ADMIN_STALE","ADMIN_ACCOUNT","ADMIN_INVALID","ADMIN_SITE_CODE"].includes(data.issue)?data.issue:"orgUnavailable");
        return;
      }
      if(data.members)set(data);
      if(change){
        if(change.kind==="plant")edit(false);
        if(change.kind==="plant")pick(data.sites.find((s:Plant)=>s.code===change.plant.code.trim().toUpperCase())?.id??"");
        if(change.kind==="add")search("");
        if(change.kind==="create"||change.kind==="rename")await refresh(data.created);
        if(change.kind==="plant"||change.kind==="plantArchive")await refresh(organization);
        done(true);
      }
    }catch{if(!c.signal.aborted)fail("orgUnavailable");}
    finally{if(!c.signal.aborted){wait(false);active.current=null;}}
  }
  useEffect(()=>{
    void load();
    return ()=>{active.current?.abort();active.current=null;};
  },[organization,actor]);
  const options=roles.map(role=><option key={role} value={role}>{t("role_"+role)}</option>);
  const {ask,prompt}=useSettingsConfirm();
  async function confirm(change:AdminChange,summary:string){
    if(!disabled&&await ask({title:t("teamConfirm"),body:summary}))void load(change);
  }
  return <div className="pp-team">{prompt}
    {pending&&<Loading compact={!!team}/>}
    {issue&&<button type="button" disabled={disabled} role="alert" onClick={()=>load()}>{t(issue)} · {t("refreshData")}</button>}
    {saved&&<small role="status">{t("teamSaved")}</small>}
    {team&&<>
      {handover&&!team.members.some(m=>m.id!==actor&&m.active&&m.role==="admin")&&
        <form className="pp-handover" onSubmit={e=>{
          e.preventDefault();
          const fields=new FormData(e.currentTarget);
          const member=team.members.find(m=>m.id===fields.get("successor")&&m.id!==actor&&m.active);
          if(member)confirm({kind:"update",id:member.id,role:"admin",active:true,previous:{role:member.role,active:true}},
            team.name+" · "+(member.email??member.id)+" → "+t("role_admin"));
          else if(fields.get("email")){
            const email=String(fields.get("email")).trim();
            if(email)confirm({kind:"add",email,role:"admin"},team.name+" · "+email+" → "+t("role_admin"));
          }
        }}>
          <strong>{t("handover")} · {team.name}</strong>
          {team.members.some(m=>m.id!==actor&&m.active)?
            <select name="successor" aria-label={t("handover")} required defaultValue="" disabled={disabled}>
              <option value="" disabled>—</option>
              {team.members.filter(m=>m.id!==actor&&m.active).map(m=><option key={m.id} value={m.id}>{m.email??m.id}</option>)}
            </select>:<><label>{t("teamAdd")}<input type="email" name="email" required disabled={disabled} maxLength={320}/></label>
              <small>{t("teamExisting")}</small></>}
          <button className="primary" disabled={disabled}>{t("teamGrant")} · {t("role_admin")}</button>
        </form>}
      <details><summary>{t("buyerScopes")}</summary>
        <p>{t("buyerHelp")}</p>
        <select value={family} disabled={disabled} aria-label={t("buyerScopes")} onChange={e=>chooseFamily(e.target.value)}>
          <option value="">{team.name} · {t("wholeCompany")}</option>
          {team.families.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <form key={family+previous} onSubmit={e=>{e.preventDefault();void load({kind:"scope",family:family||null,previous,buyers:new FormData(e.currentTarget).getAll("buyers").map(String)});}}>
          {team.members.filter(m=>m.active&&m.role!=="viewer").map(m=><label key={m.id}>
            <input disabled={disabled} type="checkbox" name="buyers" value={m.id} defaultChecked={assigned.includes(m.id)}/>{m.email??m.id}
          </label>)}
          <button className="primary" disabled={disabled}>{t("saveEntry")}</button>
        </form>
      </details>
      <details><summary>{t("plants")} · {team.sites.length}</summary>
        <div className="model-actions site-actions">
          {[false,true].map(a=><button type="button" key={String(a)} aria-pressed={a===archived} disabled={disabled}
            onClick={()=>{archive(a);edit(false);}}>{t(a?"batch_archived":"livePlants")} · {team.sites.filter(s=>!!s.archived===a).length}</button>)}
          {!archived&&<button type="button" disabled={disabled} title={t("plantNew")} onClick={()=>{pick("");edit(true);}}><Plus size={16}/> {t("plantNew")}</button>}
        </div>
        {!editing&&<div className="plant-stack">
          {cards.map(p=><motion.article layout key={p.id} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <div><strong><MapPin size={16}/> {p.code} · {p.name}</strong>
              <p>{[p.details.address,p.details.postcode,p.details.city,p.details.country].filter(Boolean).join(" ")||t("plantNoAddress")}</p>
              <small>{team.members.filter(m=>m.active&&p.details.buyers?.includes(m.id)).map(m=>m.email).join(" · ")}</small></div>
            {!archived&&<button type="button" disabled={disabled} title={t("editEntry")} onClick={()=>{pick(p.id);edit(true);}}><Pencil size={17}/></button>}
            <button type="button" disabled={disabled} title={t(archived?"restoreEntry":"archiveEntry")}
              onClick={()=>confirm({kind:"plantArchive",id:p.id,archived:!archived},t(archived?"restoreEntry":"archiveEntry")+" · "+p.name)}>
              {archived?<ArchiveRestore size={17}/>:<Archive size={17}/>}</button>
          </motion.article>)}
        </div>}
        {editing&&<form className="plant-editor" key={site+"-"+record?.revision} onSubmit={async e=>{
          e.preventDefault();
          const f=new FormData(e.currentTarget);
          const read=(k:string)=>String(f.get(k)??"").trim();
          const code=read("code").toUpperCase();
          if(record&&code!==record.code&&!await ask({title:record.code+" → "+code,body:t("siteRenameHint")}))return;
          void load({kind:"plant",plant:{previousCode:record?.code,latitude:read("latitude")?Number(read("latitude")):null,longitude:read("longitude")?Number(read("longitude")):null,id:site,revision:record?.revision??0,code:read("code"),name:read("name"),
            details:{...Object.fromEntries(siteFields.map(k=>[k,read(k)])),buyers:f.getAll("buyers").map(String)}}});
        }}>
          <label>{t("erpSite")}<input name="code" required maxLength={60} defaultValue={record?.code} placeholder="C64"/></label>
          <label>{t("plantName")}<input name="name" required maxLength={120} defaultValue={record?.name} placeholder="La Turballe"/></label>
          <small>{t("noPlantPoint")}</small>
          <AddressLookup/><input type="hidden" name="latitude" defaultValue={record?.latitude??""}/><input type="hidden" name="longitude" defaultValue={record?.longitude??""}/>
          {siteFields.map(k=><label key={k}>{t("plant_"+k)}<input name={k} onChange={e=>{if(["city","address","postcode","country"].includes(k))for(const key of ["latitude","longitude"])(e.target.form!.elements.namedItem(key) as HTMLInputElement).value="";}} maxLength={180} defaultValue={record?.details[k]}/></label>)}
          <fieldset><legend>{t("plantBuyers")}</legend>
            {team.members.filter(m=>m.active&&m.role!=="viewer").map(m=><label key={m.id}><input type="checkbox" name="buyers" value={m.id} defaultChecked={record?.details.buyers?.includes(m.id)}/>{m.email??m.id}</label>)}
          </fieldset>
          <button className="primary" disabled={disabled}>{t("saveEntry")}</button>
          <button type="button" disabled={disabled} onClick={()=>edit(false)}>{t("cancel")}</button>
        </form>}
      </details>
      <details><summary>{team.name} · {t("teamCompanies")}</summary>
        {(["rename","create"] as const).map(kind=><form key={kind+team.name} onSubmit={e=>{
          e.preventDefault();
          const name=String(new FormData(e.currentTarget).get("name")).trim();
          if(name)confirm(kind==="create"?{kind,name}:{kind,name,previous:team.name},t("team_"+kind)+" · "+name);
        }}>
          <label>{t("team_"+kind)}<input name="name" disabled={disabled} defaultValue={kind==="rename"?team.name:""} required maxLength={120}/></label>
          <button disabled={disabled} className="primary">{t(kind==="rename"?"saveEntry":"team_create")}</button>
        </form>)}
        <small>{t("teamEmpty")}</small>
      </details>
      <details><summary>{t("teamRights")}</summary>
        {roles.map(r=><p key={r}><b>{t("role_"+r)}</b> · {t("team_"+r)}</p>)}
      </details>
      <form key={team.members.length} onSubmit={e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        const email=String(fields.get("email")).trim(),role=fields.get("role") as Member["role"];
        confirm({kind:"add",email,role},team.name+" · "+email+" → "+t("role_"+role));
      }}>
        <label>{t("teamAdd")}<input name="email" type="email" maxLength={320} placeholder={t("authEmail")} disabled={disabled} required/></label>
        <small>{t("teamExisting")}</small>
        <select name="role" aria-label={t("teamRole")} disabled={disabled}>{options}</select>
        <button className="primary" disabled={disabled}>{t("teamGrant")}</button>
      </form>
      <strong>{t("teamUsers")} · {team.members.length}</strong>
      <DirectoryChart pool visit={search} root={{name:team.name,children:roles.map(role=>({name:t("role_"+role),
        children:team.members.filter(m=>m.active&&m.role===role).map(m=>({name:m.email??m.id}))})).filter(g=>g.children.length)}}/>
      {(query||team.members.length>6)&&<input type="search" value={query} aria-label={t("search")} placeholder={t("search")} onChange={e=>search(e.target.value)}/>}
      {team.members.filter(m=>(m.email??m.id).toLowerCase().includes(query.trim().toLowerCase())).map(m=>{
        const label=m.email??m.id;
        function update(role:Member["role"],enabled:boolean){
          confirm({kind:"update",id:m.id,role,active:enabled,previous:{role:m.role,active:m.active}},
            team!.name+" · "+label+" → "+(enabled?t("role_"+role):t("teamInactive")));
        }
        return <div key={m.id} className="pp-member">
          <strong>{label}</strong>
          {m.id===actor?<small>{t("role_admin")} · {t("teamYou")}</small>:<>
            <select aria-label={t("teamRole")+" · "+label} value={m.role} disabled={disabled||!m.active}
              onChange={e=>update(e.target.value as Member["role"],m.active)}>{options}</select>
            {!m.active&&<small>{t("teamInactive")}</small>}
            <button type="button" disabled={disabled} onClick={()=>update(m.role,!m.active)}>
              {t(m.active?"teamSuspend":"teamRestore")}</button>
          </>}
        </div>;
      })}
    </>}
  </div>;
}
