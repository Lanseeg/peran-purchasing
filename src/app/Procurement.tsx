import dynamic from "next/dynamic";
import {useContext,useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChartColumn,ClipboardList,CloudUpload,Flag,LockKeyhole,MessageSquare,CalendarDays,ChevronLeft,ChevronRight,RefreshCw} from "lucide-react";
import {DeskTools} from "./DeskTools";
import {Chart} from "./Chart";
import {Loading} from "./Loading";
import type {procurement} from "../db/procurement";

const PlantMap=dynamic(()=>import("./PlantMap"),{ssr:false});
type Book=Awaited<ReturnType<typeof procurement>>;
type Stats=Book["stats"][number];
const tabs=[["pilot",ChartColumn],["review",ClipboardList],["sync",CloudUpload]] as const;

export default function Procurement(){
  const {organization,expectedUser,period,plant,update}=useContext(DeskTools);
  const {t,i18n}=useTranslation();
  const locale=i18n.language==="fr"?"fr-FR":"en-US";
  const [tab,go]=useState<typeof tabs[number][0]>("pilot");
  const [filter,set]=useState({supplier:"",buyer:"",planner:"",band:"",page:0});
  const [site,select]=useState("");
  const [book,show]=useState<Book>();
  const [failed,fail]=useState(false);
  const [revision,retry]=useState(0);
  const [trend,change]=useState(false);
  const {supplier,buyer,planner,band,page}=filter;
  const body=JSON.stringify({organization,expectedUser,action:"procurement",filter:{year:period,plant:plant||site,supplier,buyer,planner,band:band===""?undefined:Number(band),page}});
  useEffect(()=>{
    const c=new AbortController();
    fail(false);show(undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,
      signal:AbortSignal.any([c.signal,AbortSignal.timeout(45000)])})
      .then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(!c.signal.aborted)show(data.book);})
      .catch(()=>{if(!c.signal.aborted)fail(true);});
    return ()=>c.abort();
  },[body,revision,update]);
  const date=(v:string)=>v?new Date(v+"T00:00:00").toLocaleDateString(locale):"—";
  const money=(v:number|null,currency="EUR")=>v==null?"—":v.toLocaleString(locale,{style:"currency",currency});
  const rate=(s:Stats)=>s.complete?100*s.ontime/s.complete:null;
  const percent=(n:number|null)=>n==null?"—":n.toLocaleString(locale,{maximumFractionDigits:1})+" %";
  const title=(s:Stats)=>s.code===s.name?s.code:s.code+" · "+s.name;
  const bands=[t("pcUpcoming"),"1–5","6–10","11–20","21–30","> 30",t("pcUndated")];
  const total=book?.stats[0],sites=book?.stats.slice(1)??[];
  function review(id="",bucket=""){
    select(id);set({...filter,band:bucket,page:0});go("review");
  }
  function choose(key:"buyer"|"planner"|"supplier"|"band",values:{id:string;name:string}[],label:string){
    return <label>{label}<select name={"proc-"+key} disabled={!values.length} value={filter[key]}
      onChange={e=>set({...filter,[key]:e.target.value,page:0})}>
      <option value="">{values.length?t("pcAll"):t("pcUnavailable")}</option>
      {values.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
    </select></label>;
  }
  const opts=(values:string[]|null)=>values?.map(id=>({id,name:id}))??[];
  const refresh=()=>retry(r=>r+1);
  return <section className="workspace pc-beta">
    <div className="pc-nav">{tabs.map(([key,Icon])=><button key={key} aria-pressed={tab===key} onClick={()=>{
      if(key==="pilot"){select("");set({...filter,band:"",page:0});}
      go(key);
    }}><Icon size={16}/>{t("pc_"+key)}</button>)}
      <button title={t("refreshData")} aria-label={t("refreshData")} onClick={refresh}><RefreshCw size={16}/></button>
    </div>
    {tab==="sync"?<section className="pc-sync">
      <strong><LockKeyhole size={16}/> {t("pcMock")}</strong><p>{t("pcSyncHelp")}</p>
      {["SAP","Sage 100 US",t("pcCSV")].map((name,i)=><div key={name}>
        <CloudUpload size={23}/><div><b>{name}</b><small>{t(["pcSAP","pcSage","pcFile"][i])}</small></div>
        <button disabled>{t("pcPreview")}</button>
      </div>)}
      <small>{t("pcFields")}</small>
      <fieldset disabled>
        <legend>{t("pcExample")} · US-01 / EX-001 / 10</legend>
        <label>{t("field_acceptedOn")}<input type="date" name="mock-accepted" value="2027-01-19" readOnly/></label>
        <label>{t("field_statisticalOn")}<input type="date" name="mock-statistical" value="2027-01-15" readOnly/></label>
        <label>{t("pcComment")}<input name="mock-note" placeholder="—" readOnly/></label>
        <button><Flag size={14}/>{t("pcFlag")}</button>
      </fieldset>
    </section>:failed?<button onClick={refresh}>{t("spError")} · {t("refreshData")}</button>:!book||!total?<Loading/>:<>
      <div className="pc-filters">
        {choose("supplier",book.suppliers??[],t("supplier"))}
        {choose("buyer",opts(book.buyers),t("field_buyerGroup"))}
        {choose("planner",opts(book.planners),t("field_planner"))}
        {tab==="review"&&choose("band",bands.map((name,i)=>({name:i>0&&i<6?name+" "+t("pcDays"):name,id:String(i)})),t("pcDelay"))}
      </div>
      <small>{site&&<button onClick={()=>{select("");set({...filter,page:0});}}>{sites[0]?.code??t("plants")} ×</button>} {t("pcPeriod")} · {period??t("allPeriods")} · {t("pcAsOf")} {date(book.today)}</small>
      <div className="pc-kpis">
        <div>{t("abcSpend")}<b>{money(total.amount)}</b></div>
        <div>{t("pcOpen")}<b>{money(total.balance)}</b></div>
        <button onClick={()=>review(site)}>{t("pcLines")}<b>{total.lines} / {total.orders}</b></button>
        <div>{t("pcLate")}<b>{total.late}</b></div>
        <div title={t("delivery18")}>OTD · {total.ontime}/{total.complete}<b>{percent(rate(total))}</b></div>
      </div>
      {total.unknown>0&&<small role="status">{t("pcUnknown")} · {total.unknown}</small>}
      {sites.length>0&&(total.amount==null||total.balance==null)&&<small>{t("fxBlocked")}</small>}
      {tab==="pilot"?<>
        {sites.length>0?<><PlantMap sites={sites.map((s,index)=>({
          name:s.code,label:money(s.balance)+" · OTD "+percent(rate(s)),index,amount:s.balance??0,
          latitude:s.latitude??undefined,longitude:s.longitude??undefined,tone:s.balance==null||!s.complete?"#858996":rate(s)!>=95?"#248a74":rate(s)!>=85?"#ed872a":"#cd4d60"
        }))} visit={i=>review(sites[i].site!)}/>
        <small>{t("pcMap")}</small>
        <div className="pc-sites">{sites.map(s=><button key={s.site} onClick={()=>review(s.site!)}>
          <b>{title(s)}</b><span>{t("abcSpend")} · {money(s.amount)}</span>
          <span>{t("pcOpen")} · {money(s.balance)}</span><strong>OTD {percent(rate(s))} · {s.lines} {t("pcOpenLines")}</strong>
        </button>)}</div></>:<p>{t("noLinkedOrders")}</p>}
        <div className="pc-nav"><button aria-pressed={!trend} onClick={()=>change(false)}>{t("pcDelay")}</button>
          <button aria-pressed={trend} onClick={()=>change(true)}>{t("pcMonthly")}</button></div>
        {trend?book.months?.length?<Chart mode="trend" rows={book.months.map((m,index)=>({index,label:m.month,value:m.rate}))}
          format={percent} title={t("pcMonthly")} visit={()=>{}}/>:<small>{t("pcUnavailable")}</small>:
          total.late>0?<><small>{t("pcDepth")} · {total.depth} / {total.worst} {t("pcDays")}</small>
          <Chart mode="bars" integer rows={total.bands.map((value,index)=>({value,index,label:bands[index+1]+" "+t("pcDays")}))}
            title={t("pcLate")} format={String} visit={i=>review("",String(i+1))}/></>:<small>{t("pcLate")} · 0</small>}
        <details><summary>{t("pcMethod")}</summary><p>{t("delivery18")}</p><p>{t("pcMethodHelp")}</p></details>
      </>:<>
        <small><LockKeyhole size={13}/> {t("pcMock")} · {t("pcLocked")}</small>
        <div className="pc-pages"><b>{book.matches} {t("pcOpenLines")}</b>
          <button aria-label={t("pcPrev")} disabled={!page} onClick={()=>set({...filter,page:page-1})}><ChevronLeft size={16}/></button>
          {page+1} / {Math.max(1,Math.ceil(book.matches/40))}
          <button aria-label={t("pcNext")} disabled={(page+1)*40>=book.matches} onClick={()=>set({...filter,page:page+1})}><ChevronRight size={16}/></button>
        </div>
        {Array.from(new Set(book.rows?.map(l=>l.supplier))).map(id=>{
          const rows=book.rows!.filter(l=>l.supplier===id);
          return <details key={id} open className="pc-group"><summary>{rows[0].vendor} · {rows.length} {t("pcOnPage")}</summary>
            {rows.map(l=><div key={l.id} className="pc-line">
              <div><b>{l.source} · {l.site} · {l.po} / {l.line}</b><span>{l.item} {l.label}</span>
                <small>{[l.buyer,l.planner].filter(Boolean).join(" · ")}</small></div>
              <div><strong>{money(l.value,l.currency)}</strong><span>{l.remaining} / {l.qty} {l.unit}</span>
                <small data-late={Number(l.days)>0}>{l.days==null?t("pcUndated"):l.days>0?"+"+l.days+" "+t("pcDays"):t("pcUpcoming")}</small></div>
              <div><small>{t("field_due")} · {date(l.due)}</small>
                <small>{t("field_acceptedOn")} · {date(l.accepted)}</small>
                <small>{t("field_statisticalOn")} · {date(l.statistical)}</small></div>
              <div className="pc-disabled">
                <button disabled title={t("pcNewDate")} aria-label={t("pcNewDate")}><CalendarDays size={16}/></button>
                <button disabled title={t("pcComment")} aria-label={t("pcComment")}><MessageSquare size={16}/></button>
                <button disabled title={t("pcFlag")} aria-label={t("pcFlag")}><Flag size={16}/></button>
              </div>
            </div>)}</details>;
        })}
      </>}
    </>}
  </section>;
}
