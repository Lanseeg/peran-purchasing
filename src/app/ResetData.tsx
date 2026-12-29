import {useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {TriangleAlert} from "lucide-react";

export function ResetData({org,actor,busy}:{org:{id:string;name:string};actor:string;busy:boolean}){
  const {t}=useTranslation();
  const [scope,choose]=useState("");
  const [name,confirmName]=useState("");
  const [pending,wait]=useState(false);
  const [issue,fail]=useState("");
  const disabled=busy||pending;
  const summary=scope==="catalog"?"resetCatalog":"resetPurchases";
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(disabled||!scope||name!==org.name)return;
    const form=e.currentTarget;
    const password=new FormData(form).get("password");
    if(!password || !window.confirm(org.name+"\n"+t(summary)+"\n"+t("resetWarning")))return;
    form.reset();
    wait(true);fail("");
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"resetData",organization:org.id,expectedUser:actor,name,scope,password})});
      const result=await response.json();
      if(response.ok&&result.reset===true){
        window.alert(t("resetDone"));
        window.location.reload();
        return;
      }
      fail(["authLimit","authFailed"].includes(result.issue)?result.issue:"resetFailed");
    }catch{fail("resetFailed");}
    finally{wait(false);}
  }
  return <section className="reset-data">
    <strong>{t("resetTitle")} · {org.name}</strong>
    <small>{t("resetKeep")}</small>
    <label>{t("resetScope")}
      <select value={scope} disabled={disabled} onChange={e=>{choose(e.target.value);confirmName("");fail("");}}>
        <option value="">—</option>
        <option value="purchases">{t("resetShort")}</option>
        <option value="catalog">{t("resetFull")}</option>
      </select>
    </label>
    {scope&&<form key={scope} method="post" onSubmit={submit}>
      <strong>{t(summary)}</strong>
      <small>{t("resetWarning")}</small>
      <label>{t("resetType")} · {org.name}
        <input required disabled={disabled} value={name} onChange={e=>confirmName(e.target.value)} autoComplete="off"/>
      </label>
      <label>{t("authPassword")}
        <input required type="password" disabled={disabled} name="password" autoComplete="current-password"/>
      </label>
      <button type="submit" disabled={disabled||name!==org.name}><TriangleAlert size={16}/>{t(pending?"authWait":"resetTitle")}</button>
      {issue&&<small role="alert">{t(issue)}</small>}
    </form>}
  </section>;
}
