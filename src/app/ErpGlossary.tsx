import {useState} from "react";
import {useTranslation} from "react-i18next";
import {BookOpen,ExternalLink} from "lucide-react";
import {lexicon,normalizeTerm,references,systems} from "./erp-lexicon";

export function ErpGlossary(){
  const {t,i18n}=useTranslation();
  const [system,choose]=useState(0);
  const [query,search]=useState("");
  const fr=i18n.language.startsWith("fr");
  const terms=normalizeTerm(query).split(/\s+/);
  const rows=lexicon[system].filter(([code,field,french,english])=>{
    const text=normalizeTerm([code,t("field_"+field),fr?french:english].join(" "));
    return terms.every(term=>text.includes(term));
  });
  return <section className="pp-lexicon">
    <h3><BookOpen size={19}/>{t("spend")} / {t("erpAnalysis")}</h3>
    <p>{t("lexGuide")}</p>
    <div className="pp-systems">{systems.map((name,i)=>
      <button key={name} type="button" aria-pressed={i===system} onClick={()=>{choose(i);search("");}}>{name}</button>)}</div>
    <input type="search" aria-label={t("lexSearch")} placeholder={t("lexSearch")} value={query} onChange={e=>search(e.target.value)}/>
    <div className="pp-terms" key={system+query}>
      {!rows.length&&<p role="status">{t("lexEmpty")}</p>}
      {rows.map(([code,field,french,english])=><div key={code}>
        <strong>{code}<small>{t("field_"+field)}</small></strong><p>{fr?french:english}</p>
      </div>)}
    </div>
    <footer>{t("lexReference")} {references[system].map(([label,url])=>
      <a key={url} href={url} target="_blank" rel="noopener noreferrer">{label}<ExternalLink size={13}/></a>)}</footer>
  </section>;
}
