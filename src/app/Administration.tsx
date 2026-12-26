import {Loading} from "./Loading";
import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {UsersRound} from "lucide-react";
import {roles,type Member,type AdminChange} from "../db/administration";

type Props={organization:string;actor:string;busy:boolean;refresh:(id?:string)=>Promise<unknown>};
export function Administration(props:Props){
  const [open,toggle]=useState(false);
  const {t}=useTranslation();
  return <details className="pp-admin" onToggle={e=>toggle(e.currentTarget.open)}>
    <summary><UsersRound size={18}/>{t("teamTitle")}</summary>
    {open&&<Team {...props}/>}
  </details>;
}
function Team({organization,actor,busy,refresh}:Props){
  const {t}=useTranslation();
  const [team,set]=useState<{name:string;members:Member[]}>();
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
        fail(["ADMIN_STALE","ADMIN_ACCOUNT","ADMIN_INVALID"].includes(data.issue)?data.issue:"orgUnavailable");
        return;
      }
      if(data.members)set(data);
      if(change){
        if(change.kind==="add")search("");
        if(change.kind==="create"||change.kind==="rename")await refresh(data.created);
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
  function confirm(change:AdminChange,summary:string){
    if(!disabled&&window.confirm(t("teamConfirm")+"\n"+summary))void load(change);
  }
  return <div className="pp-team">
    {pending&&<Loading compact={!!team}/>}
    {issue&&<button type="button" disabled={disabled} role="alert" onClick={()=>load()}>{t(issue)} · {t("refreshData")}</button>}
    {saved&&<small role="status">{t("teamSaved")}</small>}
    {team&&<>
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
      {team.members.length>6&&<input type="search" value={query} aria-label={t("search")} placeholder={t("search")} onChange={e=>search(e.target.value)}/>}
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
