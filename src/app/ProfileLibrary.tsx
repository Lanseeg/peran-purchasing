import {BlankTemplates} from "./BlankTemplates";
import {Loading} from "./Loading";
import {ImportHelp} from "./ImportHelp";
import {BatchReview,ImportHistory,type Draft} from "./BatchReview";
import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {ImportDesk} from "./ImportDesk";
import type {Change,Revision} from "../db/profile-library";
import type {Profile} from "../imports/models";

type Props={file?:File;pick:()=>void;refresh:()=>void;organization:string;user:string;legacy:()=>void;profiles:Profile[];save:(p:Profile)=>void};
const key=(p:Profile)=>JSON.stringify([p.site,p.source,p.kind,p.variant.toUpperCase()]);
export function ProfileLibrary(props:Props){
  const {t,i18n}=useTranslation();
  const [library,set]=useState<{history:Revision[];writable:boolean}>();
  const [draft,stage]=useState<Draft>();
  const [tab,go]=useState("file");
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
  const active=heads.find(p=>draft && key(p)===key(draft.profile) && !p.archived);
  const access={organization:props.organization,user:props.user,refresh:props.refresh};
  return <>
    <div className="import-tabs">
      {["file","models",...(remote&&library?.writable?["history"]:[])].map(k=>
        <button key={k} aria-pressed={tab===k} disabled={busy} onClick={()=>go(k)}>{t("batch_"+k)}</button>)}
    </div>
    {tab==="file" && !draft && <ImportHelp/>}
    {tab==="history" && <ImportHistory {...access}/>}
    {tab==="models" && !remote && <section>
      <p>{t("erpLocal")}</p>{!props.profiles.length&&<p>{t("libEmpty")}</p>}
      {props.profiles.map(p=><p key={key(p)}>{p.site} · {p.source} · {p.variant} v{p.version}</p>)}
    </section>}
    {tab==="models" && library && !library.writable && <p>{t("libViewer")}</p>}
    {tab==="file" && !props.file && <BlankTemplates/>}
    {tab==="file" && <button className="center-drop" onClick={props.pick}>{t(props.file?"batch_replace":"batch_pick")} · CSV / XLSX</button>}
    {error && <p role="alert">{t(error)} <button onClick={()=>request()}>{t("libReload")}</button></p>}
    {busy && <Loading compact label={t("authWait")}/>}
    {tab==="models" && library?.writable && <details open className="profile-history">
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
    <div hidden={tab!=="file"}>
      {draft?<BatchReview {...access} back={()=>stage(undefined)} draft={draft} id={active?.id}/>:
        props.file && (!remote||library) && <ImportDesk {...props} file={props.file}
        key={remote?library?.history.map(p=>p.date).join():0}
        remote={remote} writable={library?.writable??true} busy={busy}
        profiles={remote?heads.filter(p=>!p.archived):props.profiles}
        archived={heads.filter(p=>p.archived)}
        save={async d=>{
          const p=d.profile;
          if(!remote){props.save(p);stage(d);return true;}
          const old=heads.find(h=>key(h)===key(p));
          const same=old && !old.archived && old.header===p.header && p.itemScope===old.itemScope &&
            p.vendorScope===old.vendorScope && p.formats.calendar===old.formats.calendar &&
            p.formats.decimal===old.formats.decimal && p.headers.length===old.headers.length &&
            p.headers.every((h,i)=>h.trim()===old.headers[i] && p.map[i]===old.map[i]);
          if(!same && !await request({action:"save",profile:p}))return false;
          stage(d);return true;
        }}/>}
    </div>
  </>;
}
