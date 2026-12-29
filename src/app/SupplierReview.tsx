import {Loading} from "./Loading";
import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {score} from "./supplier-score";
import type {Assessment,Insights} from "../db/supplier-review";

type Props={plant?:string;period?:number;campaign?:number;onSaved?:()=>void;onDraft?:(dirty:boolean)=>void;organization:string;expectedUser:string;code:string;busy:boolean;writable:boolean};
async function request({organization,expectedUser,code,plant}:Pick<Props,"plant"|"organization"|"expectedUser"|"code">,year:number,change?:Assessment,signal?:AbortSignal){
  const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal,
    body:JSON.stringify({action:"supplierReview",plant,organization,expectedUser,code,year,change})});
  const result=await res.json();
  if(!res.ok) throw Error(result.issue||"orgUnavailable");
  return result as Insights;
}
// Refresh other open review views without resetting the paged supplier directory.
export function useReviewChanges(refresh:()=>void){
  useEffect(()=>{
    window.addEventListener("peran:review",refresh);
    return ()=>window.removeEventListener("peran:review",refresh);
  },[refresh]);
}

export function SupplierReview(props:Props){
  const {t,i18n}=useTranslation();
  const [manual,choose]=useState(false);
  const [localYear,setYear]=useState(()=>new Date().getFullYear());
  // Freeze the window filter until the assessment is saved or cancelled.
  const [draftScope,pin]=useState<{period?:number;plant?:string}>();
  const {period:selected,plant}=draftScope??props;
  const period=selected && selected>=1900 && selected<=2200 ? selected : undefined;
  const year=props.campaign??period??localYear;
  const [data,setData]=useState<Insights>();
  const [draft,setDraft]=useState<Assessment>();
  const [pending,wait]=useState(false);
  const [message,tell]=useState("");
  const [retry,reload]=useState(0);
  const {code,organization,expectedUser}=props;
  useEffect(()=>{
    const controller=new AbortController();
    setData(undefined);setDraft(undefined);tell("");
    request({code,organization,expectedUser,plant},year,undefined,controller.signal)
      .then(result=>{if(controller.signal.aborted)return;
        if(!manual&&!period&&!props.campaign&&!result.stats.lines&&result.latest&&result.latest>=1900&&result.latest<=2200&&result.latest!==year)setYear(result.latest);
        else setData(result);})
      .catch(()=>{if(!controller.signal.aborted)tell("orgUnavailable");});
    return ()=>controller.abort();
  },[year,code,organization,expectedUser,plant,retry,manual,props.campaign,period]);
  if(!data) return message?<button onClick={()=>reload(v=>v+1)}>{t(message)} · {t("refreshData")}</button>:
    <Loading shape={props.campaign===undefined?"review":undefined}/>;
  const {assessment:a,stats:s}=data;
  const form=draft??a;
  const disabled=pending || props.busy;
  const fmt=(n:string|null,suffix:string)=>n===null?"—":Number(n).toLocaleString(i18n.language,{maximumFractionDigits:3})+" "+suffix;
  const rated=form.grades.replaceAll("-","").length;
  const years=[...new Set([...data.years,year,...Array.from({length:12},(_,i)=>new Date().getFullYear()+1-i)])]
    .filter(y=>y>=1900 && y<=2200).sort((a,b)=>b-a);
  const overall=score(form.grades);
  async function save(){
    if(!draft || disabled) return;
    const turnover=draft.turnover?.trim().replace(/\s/g,"").replace(",",".")||null;
    if(turnover!==null && (!/^\d{1,20}(\.\d{1,2})?$/.test(turnover)||+turnover<=0)){tell("badSales");return;}
    wait(true);tell("");
    try{
      setData(await request({...props,plant},year,{...draft,turnover}));
      pin(undefined);setDraft(undefined);props.onDraft?.(false);props.onSaved?.();tell("entrySaved");
      window.dispatchEvent(new Event("peran:review"));
    }catch(e){tell(e instanceof Error && e.message==="supplierConflict"?"supplierConflict":"orgUnavailable");}
    finally{wait(false);}
  }
  return <section className="supplier-review">
    <div className="review-top"><strong>{t("relation")}</strong>
      <select aria-label={t("annualYear")} value={year} disabled={disabled||!!draft||period!==undefined||props.campaign!==undefined} onChange={e=>{choose(true);setYear(+e.target.value);}}>
        {years.map(y=><option key={y}>{y}</option>)}
      </select>
    </div>
    <div className="relation-grid">
      {[[t("annualSpend"),fmt(s.spend,a.currency)],[t("annualSales"),fmt(a.turnover,a.currency)],
        [t("ourShare"),fmt(s.share,"%")],[t("theirShare"),fmt(s.dependency,"%")],
        [t("attraction"),a.attraction===null?"—":a.attraction+" / 10"],
        [t("rating"),score(a.grades)===null?"—":score(a.grades)+" %"]].map(([label,value])=>
        <div key={label}><small>{label}</small><b>{value}</b></div>)}
    </div>
    <small>{t("relation18")}</small>
    {s.missing>0 && <strong>{t("missingFX")}</strong>}
    {Number(s.dependency)>100 && <strong>{t("checkSales")}</strong>}
    {message && <small role="status">{t(message)}</small>}
    {props.writable&&!draft&&<button className="edit-review" disabled={disabled}
      onClick={()=>{pin({period,plant});setDraft(a);props.onDraft?.(true);tell("");}}>{t("assess")}</button>}
    {draft && <div className="review-inputs">
      <label>{t("annualSales")}<input disabled={disabled} inputMode="decimal" placeholder="0,00" value={draft.turnover??""}
        onChange={e=>setDraft({...draft,turnover:e.target.value})}/></label>
      <label>{t("field_currency")}<select disabled={disabled} value={draft.currency}
        onChange={e=>setDraft({...draft,currency:e.target.value})}>{["EUR","USD","GBP"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>{t("attraction")}<select disabled={disabled} value={draft.attraction??""}
        onChange={e=>setDraft({...draft,attraction:e.target.value===""?null:+e.target.value})}>
        <option value="">—</option>{Array.from({length:11},(_,n)=><option key={n} value={n}>{n} / 10</option>)}</select></label>
    </div>}
    <details className="ratings" open={props.campaign!==undefined||!!draft||undefined}>
      <summary>{t("rating")} · {rated}/12 {overall!==null && " · "+overall+" % · "+(overall>=90?"A":overall>=75?"B":overall>=50?"C":"D")}</summary>
      <progress max={12} value={rated}/>
      <small>{t("gradeHint")}</small>
      {[0,1,2].map(group=>{
        const pct=score(form.grades.slice(group*4,group*4+4));
        return <section key={group}><strong>{t("axis"+group)} · {pct===null?"—":pct+" %"}</strong>
          {[0,1,2,3].map(offset=>{
            const i=group*4+offset;
            return <div key={i} className="grade-row"><span>{t("criterion"+i)}</span>
              {draft?<div role="group" aria-label={t("criterion"+i)}>{[..."ABCD-"].map(g=>
                <button key={g} type="button" disabled={disabled} aria-pressed={draft.grades[i]===g}
                  onClick={()=>setDraft({...draft,grades:draft.grades.slice(0,i)+g+draft.grades.slice(i+1)})}>{g}</button>)}</div>:
                <b>{form.grades[i]}</b>}</div>;
          })}</section>;
      })}
    </details>
    {props.writable && draft && <div className="review-top">
      <button disabled={disabled} onClick={()=>{pin(undefined);setDraft(undefined);props.onDraft?.(false);tell("");reload(v=>v+1);}}>{t("cancel")}</button>
      <button disabled={disabled} className="primary save-review" onClick={save}>{t("saveEntry")}{pending&&<Loading compact label=""/>}</button>
    </div>}

  </section>;
}
