import {useState} from "react";
import dynamic from "next/dynamic";
import {useTranslation} from "react-i18next";
import {BadgeCheck,MapPin,UserRound,ChartPie,ChartColumn,ChartLine,House,ArrowUpRight,PanelsTopLeft,Truck,MapPinned} from "lucide-react";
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
  const [mode,show]=useState<"pie"|"bar"|"line"|"treemap">("pie");
  const [plant,locate]=useState("");
  const [sites,map]=useState(false);
  const [orders,review]=useState(false);
  const plants=["Nantes","Poznań","Santarém"];
  const metrics=data.map((line,i)=>({
    line,plant:plants[(i+Math.floor(i/21))%3],open:i%13===0,late:i%7===0
  })).filter(x=>(!year||String(x.line.year)===year)&&(!category||x.line.category===category)&&(!plant||x.plant===plant));
  const scope=metrics.map(x=>x.line);
  const siteRows=plants.map((p):[string,number]=>[p,total(metrics.filter(x=>x.plant===p).map(x=>x.line))]).filter(r=>r[1]>0);
  const outstanding=metrics.filter(x=>x.open).map(x=>x.line);
  const delivered=metrics.filter(x=>!x.open);
  const otd=delivered.length?Math.round(100*delivered.filter(x=>!x.late).length/delivered.length)+" %":"—";
  const rows=sites?siteRows:group(scope,by);
  const timeline=year?Array.from({length:12},(_,i):[string,number]=>[
    new Date(2025,i,1).toLocaleString(i18n.language,{month:"short"}),
    total(scope.filter(r=>r.month===i+1))
  ]):group(scope,"year");
  function home(){map(false);locate("");review(false);pick("");rank("category");show("pie");}
  function open(name:string){
    if(sites){locate(name);map(false);show("bar");return;}
    if(by==="category"){pick(name);rank("item");show("bar");}
    else visit(by,name);
  }
  const modes=[
    ["pie",ChartPie,fr?"Anneau":"Ring"],
    ["treemap",PanelsTopLeft,fr?"Mosaïque":"Treemap"],
    ["bar",ChartColumn,fr?"Histogramme":"Bar chart"],
    ["line",ChartLine,year?(fr?"Évolution mensuelle":"Monthly spend"):t("trend")]
  ] as const;
  return <div className={styles.spend}>
    <div className={styles.tools}>
      <button title={t("portfolio")} aria-label={t("portfolio")} onClick={home}><House size={16}/></button>
      {modes.map(([id,Icon,label])=><button key={id} title={label} aria-label={label}
        aria-pressed={mode===id} onClick={()=>show(id)}><Icon size={17}/></button>)}
      <button title="Sites" aria-label="Sites" aria-pressed={sites} onClick={()=>{map(!sites);locate("");show("pie");}}><MapPinned size={17}/></button>
      <button title="Procurement β" aria-label="Procurement β" aria-pressed={orders} onClick={()=>review(!orders)}><Truck size={17}/></button>
      <select aria-label={t("year")} value={year} onChange={e=>select(e.target.value)}>
        <option value="">{t("all")}</option>
        {group(data,"year").map(([y])=><option key={y}>{y}</option>)}
      </select>
    </div>
    {plant&&<div className={styles.tools}><button onClick={()=>locate("")}>{plant} ×</button></div>}
    {orders&&<section className={styles.record}>
      <strong>Procurement β · {fr?"Simulation en lecture seule":"Read-only simulation"}</strong>
      <div>OTD {otd} · {fr?"Reste à livrer":"Outstanding"} <b>{money(total(outstanding))}</b></div>
      {group(outstanding,"supplier").map(([name,value])=><button key={name} className="entry" onClick={()=>visit("supplier",name)}><span>{name}</span><strong>{money(value)}</strong></button>)}
    </section>}
    <div className={styles.plot}>
      <Plot rows={mode==="line"?timeline:rows} mode={mode} money={money}
        open={label=>{if(mode!=="line")open(label);else if(!year)select(label);}}/>
    </div>
    <small>{category||t("portfolio")} · {year||"2025 – 2027"} · {fr?"Données fictives":"Sample data"}</small>
    <h1><Amount cents={total(scope)} format={money}/></h1>
    <div className={styles.tools}>
      {(["category","supplier","item"] as const).map(key=><button key={key} aria-pressed={!sites&&by===key}
        onClick={()=>{map(false);if(key==="category"){pick("");rank("category");show("pie");}else{rank(key);show("bar");}}}>
        {key==="category"?(fr?"Catégories":"Categories"):t(key)}</button>)}
    </div>
    <small>{sites?"Sites":by==="category"?(fr?"Catégories":"Categories"):t(by)} · {rows.length}</small>
    {rows.map(([name,value])=><button className="entry" key={name} onClick={()=>open(name)}>
      <span>{name}</span><strong>{money(value)} <ArrowUpRight size={13}/></strong>
    </button>)}
  </div>;
}
