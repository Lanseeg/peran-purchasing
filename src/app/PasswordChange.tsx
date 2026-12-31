import {useId,useRef,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {CircleCheck,KeyRound,LoaderCircle} from "lucide-react";

export function PasswordChange({actor,email,busy}:{actor:string;email:string;busy:boolean}){
  const {t}=useTranslation();
  const id=useId();
  const modal=useRef<HTMLDialogElement>(null);
  const [pending,wait]=useState(false);
  const [issue,fail]=useState("");
  const [done,finish]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending||busy||done)return;
    const form=event.currentTarget;
    const data=new FormData(form);
    const password=String(data.get("current")),newPassword=String(data.get("next"));
    if(newPassword!==data.get("repeat"))return fail("pwMismatch");
    if(newPassword===password)return fail("pwSame");
    if(Array.from(newPassword).length<12)return fail("pwWeak");
    wait(true);fail("");
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"changePassword",expectedUser:actor,password,newPassword})});
      const result=await response.json();
      if(response.ok&&result.changed===true){
        form.reset();finish(true);
        window.setTimeout(()=>window.location.reload(),2000);
      }else fail(["pwWrong","pwSame","pwWeak","authLimit","authUnverified"].includes(result.issue)?result.issue:"pwFailed");
    }catch{fail("pwFailed");}
    finally{wait(false);}
  }
  function close(){
    if(pending||done)return;
    modal.current?.querySelector("form")?.reset();
    fail("");modal.current?.close();
  }
  return <>
    <button type="button" className="pw-open" disabled={busy} onClick={()=>modal.current?.showModal()}>
      <KeyRound size={17}/>{t("pwChange")}
    </button>
    <dialog className="settings-confirm pw-dialog" ref={modal} aria-labelledby={id}
      onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
      <h3 id={id}><KeyRound size={19}/>{t("pwChange")}</h3>
      {done?<p role="status" className="settings-saved"><CircleCheck size={18}/>{t("pwDone")}</p>:
        <form method="post" onSubmit={submit} onInput={()=>fail("")}>
          <input type="hidden" name="username" autoComplete="username" value={email}/>
          <small>{t("pwGuide")}</small>
          {(["current","next","repeat"] as const).map(field=><label key={field}>{t("pw_"+field)}
            <input type="password" name={field} required maxLength={1024} disabled={pending}
              autoComplete={field==="current"?"current-password":"new-password"}/>
          </label>)}
          {issue&&<small role="alert">{t(issue)}</small>}
          <div><button type="button" disabled={pending} onClick={close}>{t("cancel")}</button>
            <button type="submit" className="primary" disabled={busy||pending}>
              {pending&&<LoaderCircle className="erase-spin" size={16}/>}{t(pending?"authWait":"pwChange")}</button></div>
        </form>}
    </dialog>
  </>;
}
