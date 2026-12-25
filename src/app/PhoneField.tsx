import {getCountryCallingCode,parsePhoneNumberFromString} from "libphonenumber-js/min";
import {useId,useMemo,useRef,useState} from "react";
import {Plus,X} from "lucide-react";
import {useTranslation} from "react-i18next";
import {countries,withPrefix} from "./phone-numbers";

function entry(value:string,id:number){
  const original=value.startsWith("+")?parsePhoneNumberFromString(value):undefined;
  const split=original?.country&&!original.ext&&original.number===value;
  return {id,prefix:split?"+"+original.countryCallingCode:"",local:split?original.formatNational():value};
}

export function PhoneField({values,change}:{values:string[];change?:(phones:string[])=>void}){
  const {t,i18n}=useTranslation();
  const list=useId();
  const [rows,set]=useState(()=>(values.length?values:[""]).map(entry));
  const next=useRef(rows.length);
  const options=useMemo(()=>{
    const names=new Intl.DisplayNames(i18n.language,{type:"region"});
    return countries.map(id=>({id,label:names.of(id)??id})).sort((a,b)=>a.label.localeCompare(b.label,i18n.language));
  },[i18n.language]);
  function update(items:typeof rows){
    set(items);
    change?.(items.map(r=>withPrefix(r.local,r.prefix)).filter(Boolean));
  }
  return <div className="phones18">
    <small>{t("personPhone")}</small>
    <datalist id={list}>{options.map(({id,label})=><option key={id} value={"+"+getCountryCallingCode(id)+" "+id}>{label}</option>)}</datalist>
    {rows.map((row,index)=>{
      const edit=(patch:Partial<typeof row>)=>update(rows.map(r=>r===row?{...row,...patch}:r));
      return <div className="phone18" key={row.id}>
        <input className="prefix18" type="tel" list={list} placeholder={t("prefix18")} aria-label={t("prefix18")+" "+(index+1)}
          maxLength={8} value={row.prefix} onFocus={e=>e.target.select()}
          onChange={e=>{const prefix=e.target.value;if(/^(?:\+|00)?\d{0,3}(?: [A-Z]{2})?$/.test(prefix))edit({prefix});}}
          onBlur={()=>{const digits=row.prefix.replace(/^(\+|00)/,"").split(" ")[0];edit({prefix:digits?"+"+digits:""});}}/>
        <input type="tel" aria-label={t("personPhone")+" "+(index+1)} autoComplete="tel-national" value={row.local}
          maxLength={row.prefix?45:50} onChange={e=>edit({local:e.target.value})}/>
        <input type="hidden" name="phone" value={withPrefix(row.local,row.prefix)}/>
        {rows.length>1&&<button type="button" title={t("removePhone")} aria-label={t("removePhone")+" "+(index+1)}
          onClick={()=>update(rows.filter(r=>r!==row))}><X size={15}/></button>}
      </div>;
    })}
    <button type="button" onClick={()=>update([...rows,entry("",next.current++)])}><Plus size={15}/>{t("morePhone")}</button>
  </div>;
}
