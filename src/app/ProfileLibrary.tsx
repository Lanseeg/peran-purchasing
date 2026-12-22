import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {ImportDesk} from "./ImportDesk";
import type {Change,Revision} from "../db/profile-library";
import type {Profile} from "../imports/models";

type Props={file:File;organization:string;user:string;legacy:()=>void;profiles:Profile[];save:(p:Profile)=>void};
const key=(p:Profile)=>JSON.stringify([p.site,p.source,p.kind,p.variant.toUpperCase()]);
export function ProfileLibrary(props:Props){
  const {t,i18n}=useTranslation();
  const [library,set]=useState<{history:Revision[];writable:boolean}>();
  const [saved,done]=useState("");
  const [error,fail]=useState("");
  const [busy,lock]=useState(false);
  const remote=!!props.organization;
  async function request(change?:Change,signal?:AbortSignal){
    lock(true);fail("");
    try {
      const r=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:signal??AbortSignal.timeout(20000),body:JSON.stringify({action:"profiles",
          organization:props.organization,expectedUser:props.user,change})});
      if(!r.ok) throw Error(r.status===409?"libConflict":r.status===400?"libInvalid":"libError");
      const data=await r.json();
      if(signal?.aborted) return false;
      if(change?.action==="save") done(change.profile.variant+" · v"+change.profile.version);
      set(data);return true;
    } catch(e) {
      if(!signal?.aborted) fail(e instanceof Error && ["libConflict","libInvalid"].includes(e.message)?e.message:"libError");
      return false;
    } finally {if(!signal?.aborted)lock(false);}
  }
  useEffect(()=>{
    if(!remote) return;
    const controller=new AbortController();
    void request(undefined,controller.signal);
    return ()=>controller.abort();
  },[props.organization,props.user]);
  const groups=new Map<string,Revision[]>();
  for(const p of library?.history??[]){
    if(!groups.has(key(p))) groups.set(key(p),[]);
    groups.get(key(p))!.push(p);
  }
  const heads=[...groups.values()].map(g=>g[0]);
  return <>
    {error && <p role="alert">{t(error)} <button onClick={()=>request()}>{t("libReload")}</button></p>}
    {busy && <p role="status">{t("authWait")}</p>}
    {library?.writable && <details className="profile-history">
      <summary>{t("libTitle")} · {heads.length}</summary>
      {!heads.length && <p>{t("libEmpty")}</p>}
      {heads.map(p=><details key={key(p)}>
        <summary>{p.site} · {p.source} · {p.variant} · {t("doc_"+p.kind)} · v{p.version} {p.archived&&t("libArchived")}</summary>
        {groups.get(key(p))!.map(v=><details key={v.version}>
          <summary>v{v.version} · {new Date(v.date).toLocaleString(i18n.language)} {v.archived&&t("libArchived")}</summary>
          <small>{t("erpHeader")} {v.header} · {t(v.formats.decimal?"fmt_"+v.formats.decimal:"fmtNeutral")} · {t(v.formats.calendar?"fmt_"+v.formats.calendar:"fmtNeutral")}</small>
          {v.headers.map((h,i)=><div key={i}>{h} → {t(v.map[i]==="ignore"?"erpIgnore":"field_"+v.map[i])}</div>)}
        </details>)}
        {library.writable && <button disabled={busy} onClick={()=>{
          if(window.confirm(t(p.archived?"libRestore":"libArchive")+" · "+p.variant+" ?"))
            void request({action:p.archived?"restore":"archive",profile:{...p,version:p.version+1}});
        }}>{t(p.archived?"libRestore":"libArchive")}</button>}
      </details>)}
    </details>}
    {saved ? <p role="status">{saved} · {t("libSaved")}</p> : (!remote||library) && <ImportDesk {...props} key={remote?library?.history.map(p=>p.date).join():0}
      remote={remote} writable={library?.writable??true} busy={busy}
      profiles={remote?heads.filter(p=>!p.archived):props.profiles}
      archived={heads.filter(p=>p.archived)}
      save={async p=>{
        if(!remote){props.save(p);return true;}
        return request({action:"save",profile:p});
      }}/>}
  </>;
}
