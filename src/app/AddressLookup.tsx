import {Loading} from "./Loading";
import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {MapPin,Search} from "lucide-react";
import {motion} from "framer-motion";

type Match={properties:Record<string,string>;geometry:{coordinates:[number,number]}};

type Address=Omit<import("../imports/site").ImportSite,"name">;
export function AddressLookup({onSelect}:{onSelect?:(value:Address)=>void}={}){
  const {t,i18n}=useTranslation();
  const [query,type]=useState("");
  const [matches,set]=useState<Match[]>([]);
  const [status,tell]=useState("");
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function search(){
    if(query.trim().length<3||status==="poLoading")return;
    request.current?.abort();
    const c=request.current=new AbortController();
    tell("poLoading");set([]);
    try{
      const params=new URLSearchParams({q:query.trim(),limit:"5",lang:i18n.language.startsWith("fr")?"fr":"en"});
      const r=await fetch("https://photon.komoot.io/api/?"+params,{credentials:"omit",signal:AbortSignal.any([c.signal,AbortSignal.timeout(9000)])});
      if(!r.ok)throw Error();
      const rows:Match[]=(await r.json()).features;
      if(c.signal.aborted)return;
      set(rows);tell(rows.length?"":"addressEmpty");
    }catch{if(!c.signal.aborted)tell("addressError");}
  }
  const labels=new Set<string>();
  return <div className="lookup18 wide">
    <div><input type="search" value={query} placeholder={t("addressHint")} aria-label={t("addressHint")} maxLength={200}
      onChange={e=>{request.current?.abort();type(e.target.value);set([]);tell("");}}
      onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void search();}}}/>
      <button type="button" disabled={query.trim().length<3||status==="poLoading"} onClick={search}><Search size={16}/>{t("search")}</button></div>
    <small>{t("addressInfo")} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></small>
    {status==="poLoading"?<Loading compact/>:status&&<small role="status">{t(status)}</small>}
    {matches.map(({properties:p,geometry:g},i)=>{
      const address=[p.housenumber,p.street||p.name].filter(Boolean).join(" ");
      const city=p.city||p.locality||p.district||(!p.street?p.name:"");
      const label=[address,p.postcode,city,p.country].filter(Boolean).join(", ");
      if(!label||labels.has(label))return null;
      labels.add(label);
      return <motion.button type="button" key={i} initial={{opacity:0}} animate={{opacity:1}}
        onClick={e=>{
          const [longitude,latitude]=g.coordinates;
          const values={address,city:city||"",postcode:p.postcode||"",country:p.country||"",longitude,latitude};
          if(onSelect)onSelect(values);
          else for(const [key,val] of Object.entries(values)){
            const form=e.currentTarget.form!;
            (form.elements.namedItem(key) as HTMLInputElement).value=String(val??"");
          }
          set([]);type("");tell("addressDone");
        }}><MapPin size={14}/>{label}</motion.button>;
    })}
  </div>;
}
