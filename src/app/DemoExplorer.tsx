import {useState} from "react";
import dynamic from "next/dynamic";
import {useTranslation} from "react-i18next";
import {BadgeCheck,MapPin,UserRound,ChartPie,ChartColumn,ChartLine,House,ArrowUpRight} from "lucide-react";
import type {View} from "./analytics";
import {vendors,products} from "./demo-catalog";
import {group,total} from "./spend";
import {Amount} from "./Indicators";
import styles from "./demo.module.scss";

const Plot=dynamic(()=>import("./DemoPlot"),{ssr:false});
export function DemoRecord({kind,name}:{kind:"supplier"|"item";name:string}){
  const {i18n}=useTranslation();
  const fr=i18n.language==="fr";
  const v=vendors.find(x=>x.name===name);
  const p=products.find(x=>x.name===name);
  const date=(iso:string)=>new Date(iso).toLocaleDateString(i18n.language,{timeZone:"UTC"});
  return <section className={styles.record}>
    <small>{fr?"Données fictives":"Sample data"}</small>
    {kind==="supplier"&&v&&<>
      <div><MapPin size={16}/>{v.address}</div>
      <div><UserRound size={16}/>{v.contact} · {v.email}</div>
      <div><BadgeCheck size={16}/>{v.certificate} · {v.id} · {fr?"Échéance":"Expires"} {date(v.expiry)}</div>
    </>}
    {kind==="item"&&p&&<>
      <div><BadgeCheck size={16}/>{fr?"Qualification client":"Customer qualification"} · {p.customer}</div>
      <div>{p.spec} · {p.revision} · {fr?"Approuvé le":"Approved on"} {date(p.qualified)}</div>
    </>}
  </section>;
}

export function DemoSpend({data,filtered,year,select,visit,money}:View & {money:(v:number)=>string}){
  const {t,i18n}=useTranslation();
  const fr=i18n.language==="fr";
  const [category,pick]=useState("");
  const [by,rank]=useState<"category"|"item"|"supplier">("category");
  const [mode,show]=useState<"pie"|"bar"|"line">("pie");
  const scope=category?filtered.filter(r=>r.category===category):filtered;
  const rows=group(scope,by);
  const timeline=year?Array.from({length:12},(_,i):[string,number]=>[
    new Date(2025,i,1).toLocaleString(i18n.language,{month:"short"}),
    total(scope.filter(r=>r.month===i+1))
  ]):group(scope,"year");
  function home(){pick("");rank("category");show("pie");}
  function open(name:string){
    if(by==="category"){pick(name);rank("item");show("bar");}
    else visit(by,name);
  }
  const modes=[
    ["pie",ChartPie,fr?"Anneau":"Ring"],
    ["bar",ChartColumn,fr?"Histogramme":"Bar chart"],
    ["line",ChartLine,year?(fr?"Évolution mensuelle":"Monthly spend"):t("trend")]
  ] as const;
  return <div className={styles.spend}>
    <div className={styles.tools}>
      <button title={t("portfolio")} aria-label={t("portfolio")} onClick={home}><House size={16}/></button>
      {modes.map(([id,Icon,label])=><button key={id} title={label} aria-label={label}
        aria-pressed={mode===id} onClick={()=>show(id)}><Icon size={17}/></button>)}
      <select aria-label={t("year")} value={year} onChange={e=>select(e.target.value)}>
        <option value="">{t("all")}</option>
        {group(data,"year").map(([y])=><option key={y}>{y}</option>)}
      </select>
    </div>
    <div className={styles.plot}>
      <Plot rows={mode==="line"?timeline:rows} mode={mode} money={money}
        open={label=>{if(mode!=="line")open(label);else if(!year)select(label);}}/>
    </div>
    <small>{category||t("portfolio")} · {year||"2025 – 2027"} · {fr?"Données fictives":"Sample data"}</small>
    <h1><Amount cents={total(scope)} format={money}/></h1>
    <div className={styles.tools}>
      {(["category","supplier","item"] as const).map(key=><button key={key} aria-pressed={by===key}
        onClick={()=>{if(key==="category")home();else{rank(key);show("bar");}}}>
        {key==="category"?(fr?"Catégories":"Categories"):t(key)}</button>)}
    </div>
    {rows.map(([name,value])=><button className="entry" key={name} onClick={()=>open(name)}>
      <span>{name}</span><strong>{money(value)} <ArrowUpRight size={13}/></strong>
    </button>)}
  </div>;
}
