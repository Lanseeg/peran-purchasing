import {useEffect,useRef,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {CircleCheck,LoaderCircle,TriangleAlert} from "lucide-react";
import {PasswordChange} from "./PasswordChange";
import {useSettingsConfirm} from "./SettingsConfirm";

type Block={id:string;name:string;alone:boolean};
type Props={org?:{id:string;name:string};actor:string;email:string;admin?:boolean;busy:boolean;manage?:(id:string)=>void};
type Choice={scope:"account"|"organization"|"purchases"|"catalog";title:string;description:string;target:string;id:string};

export function ResetData({org,actor,email,admin,busy,manage}:Props){
  const {t}=useTranslation();
  const {ask,prompt}=useSettingsConfirm();
  const progress=useRef<HTMLDialogElement>(null);
  const [blocked,plan]=useState<Block[]>();
  const [choice,choose]=useState<Choice>();
  const [name,typeName]=useState("");
  const [pending,wait]=useState(false);
  const [done,complete]=useState(false);
  const [issue,fail]=useState("");
  const disabled=busy||pending;
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
      body:JSON.stringify({action:"deletionPlan",expectedUser:actor})})
      .then(async response=>{
        const result=await response.json();
        if(!response.ok||!Array.isArray(result.blocked))throw Error();
        if(!controller.signal.aborted)plan(result.blocked);
      }).catch(()=>{if(!controller.signal.aborted)fail("planFailed");});
    return ()=>controller.abort();
  },[actor]);

  function option(scope:Choice["scope"],title:string,description:string,target:string,id=""){
    const active=choice?.scope===scope&&choice.id===id;
    return <div className="erase-option" data-active={active}>
      <button type="button" disabled={disabled} aria-expanded={active} onClick={()=>{
        choose(active?undefined:{scope,title,description,target,id});typeName("");if(issue!=="planFailed")fail("");
      }}><strong>{t(title)}</strong><small>{t(description)}</small></button>
      {active&&<form method="post" onSubmit={submit}>
        <label>{t(scope==="account"?"typeEmail":"resetType")} · {target}
          <input required disabled={disabled} name="confirmation" value={name} onChange={e=>typeName(e.target.value)} autoComplete="off"/>
        </label>
        <label>{t("authPassword")}
          <input required type="password" disabled={disabled} name="password" autoComplete="current-password"/>
        </label>
        <label className="erase-check"><input name="ack" required type="checkbox"/>{t("ackDelete")}</label>
        <button className="danger" type="submit" disabled={disabled||!target||name!==target}><TriangleAlert size={16}/>{t(title)}</button>
      </form>}
    </div>;
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(disabled||!choice||!choice.target||name!==choice.target)return;
    const {scope,title,description,id}=choice;
    const form=e.currentTarget;
    const data=new FormData(form);
    const password=data.get("password");
    if(!password||!data.has("ack"))return;
    const account=scope==="account",organization=scope==="organization";
    if(!await ask({title:t(title)+" · "+name,body:t(description)+" "+t(account||organization?"ackDelete":"resetWarning"),accept:t(title),danger:true}))return;
    form.reset();typeName("");wait(true);fail("");
    progress.current?.showModal();
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:account?"removeAccount":organization?"removeOrganization":"resetData",
          organization:id,expectedUser:actor,name,scope,password,confirmAccount:account,confirmOrganization:organization})});
      const result=await response.json();
      if(response.ok&&result.reset===true){
        try{
          if(account||organization&&localStorage.getItem("pp.org."+actor)===id)localStorage.removeItem("pp.org."+actor);
          if(account)for(const storage of [localStorage,sessionStorage]){
            for(const key of Object.keys(storage))if(/^(pp|peran)\./.test(key)&&key.includes(actor))storage.removeItem(key);
          }
        }catch{/* Storage may be unavailable. */}
        complete(true);
        window.setTimeout(()=>window.location.reload(),1200);
        return;
      }
      fail(["authLimit","authFailed","lastAdmin"].includes(result.issue)?result.issue:"eraseFailed");
    }catch{fail("eraseFailed");}
    progress.current?.close();wait(false);
  }
  return <section className="reset-data">
    <PasswordChange actor={actor} email={email} busy={disabled}/>
    {prompt}
    <dialog ref={progress} className="settings-confirm" aria-label={t("dataSecurity")} onCancel={e=>{e.preventDefault();e.stopPropagation();}}>
      <strong role="status" className={done?"settings-saved":""}>{done?<CircleCheck/>:<LoaderCircle className="erase-spin"/>}
        {t(done?"eraseDone":"authWait")}</strong>
    </dialog>
    {admin&&org?<><strong>{t("resetTitle")} · {org.name}</strong><small>{t("resetKeep")}</small>
      {option("purchases","resetShort","resetPurchases",org.name,org.id)}
      {option("catalog","resetFull","resetCatalog",org.name,org.id)}
    </>:org&&<small>{t("resetRestricted")}</small>}
    <strong>{email}</strong>
    {!blocked&&!issue&&<small role="status">{t("authWait")}</small>}
    {blocked?.length===0&&option("account","eraseAccount","erasePrivate",email)}
    {blocked?.map(b=><div key={b.id} className="admin-block">
      <strong><TriangleAlert size={16}/> {b.name}</strong>
      <small>{t(b.alone?"soleMember":"lastAdmin")}</small>
      {manage&&<button type="button" disabled={disabled} onClick={()=>manage(b.id)}>{t("handover")}</button>}
      {b.alone&&option("organization","eraseOrg","eraseAll",b.name,b.id)}
    </div>)}
    {issue&&<small role="alert">{t(issue)}</small>}
  </section>;
}
