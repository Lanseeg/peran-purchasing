import {Fragment} from "react";
import {Loading} from "./Loading";
import {DeskTools} from "./DeskTools";
import {useContext} from "react";
import {ArrowUpRight} from "lucide-react";
import {More} from "./Progressive";
import { ItemMatch } from "./ItemMatch";
import type { Focus } from "../db/purchasing";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Search, Coins, Tags, PackageCheck, Link2, RotateCcw } from "lucide-react";
import type { OrderBook as Report, OrderFilter } from "../db/order-book";

type Book=Omit<Report,"rows">&{rows:Report["rows"][number][]};
export type OrderContext={year?:number;launch?:number;basis?:'erp'|'budget'|'native';focus?:Focus;plant?:string;withoutItem?:boolean;family?:string;category?:string;sub?:string;treeParent?:string;currency?:string;label?:string};
type Props = {context:OrderContext;warn:(value:boolean)=>void;initial:boolean;organization:string;expectedUser:string};
const empty:OrderFilter = {query:"",year:"",currency:"",status:"all",page:1};

export function OrderBook({context,warn,initial,organization,expectedUser}:Props) {
  const {basis,focus,withoutItem,plant,family,category,sub,treeParent,label}=context;
  const {t,i18n} = useTranslation();
  const tools=useContext(DeskTools);
  const start={...empty,year:(Object.hasOwn(context,"year")?context.year:tools.period)?.toString()??"",currency:context.currency??""};
  const fr = i18n.language==="fr";
  const [book,setBook] = useState<Book>();
  const [demo,select] = useState(initial);
  const [issue,fail] = useState("");
  const [busy,lock] = useState(false);
  const [back,remember] = useState<OrderFilter>();
  const [query,type] = useState("");
  // Preserve all decimal digits from PostgreSQL, including amounts beyond JS safe integers.
  function decimal(raw:string,min=0) {
    const [whole,fraction=""] = raw.split(".");
    const digits = fraction.replace(/0+$/,"").padEnd(min,"0");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g,fr?"\u202f":",") + (digits ? (fr?",":".")+digits : "");
  }
  const controller=useRef<AbortController|null>(null);
  async function load(filter:OrderFilter,sample=demo,append=false,replace=false) {
    if (busy&&!replace) return;
    controller.current?.abort();
    const request=controller.current=new AbortController();
    lock(true);fail("");
    try {
      const response = await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"orders",organization,expectedUser,demo:sample,filter:{...filter,withoutItem,plant,family,category,sub,treeParent,valuation:basis==="budget"?"budget":"erp"},focus}),
        signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])});
      const result = await response.json();
      if(request.signal.aborted)return;
      if (!response.ok || !result.book) throw Error();
      const next:Book=result.book;
      if(append&&book&&(next.lines!==book.lines||next.erp!==book.erp||next.base!==book.base||next.canConvert!==book.canConvert)){setBook(undefined);fail("orgUnavailable");return;}
      if(append&&book){
        if(next.filter.page!==filter.page)throw Error();
        const seen=new Set(book.rows.map(r=>r.id));
        next.rows=[...book.rows,...next.rows.filter(r=>!seen.has(r.id))];
      }else type(next.filter.query);
      setBook(next);select(sample);
    } catch { if(request.signal.aborted)return;warn(true);if(!append)setBook(undefined);fail("orgUnavailable"); }
    finally { if(!request.signal.aborted)lock(false); }
  }
  useEffect(()=>{
    // Site and year belong to the window. Keep the user's other search criteria.
    const previous=book?.filter.order?back:book?.filter;
    const next=previous?{...previous,year:start.year,page:1,order:undefined,department:undefined}:start;
    remember(undefined);setBook(undefined);
    void load(next,demo,false,true);
    return ()=>controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[plant,start.year]);
  function change(values:Partial<OrderFilter>) {
    if (book) void load({...book.filter,page:1,query,...values});
  }
  const order = book?.filter.order;
  function signed(raw:string|null) {
    return raw===null ? "—" : (Number(raw)>0?"+":"")+decimal(raw,2);
  }
  const scenario = book?.filter.scenario;
  const [consolidate,setConsolidate] = useState(!!basis&&basis!=="native");
  const converted = consolidate && !!book?.canConvert;
  const selected = book?.filter.department;
  function departmentName(code:string) {
    if (!code) return t("poNoDept");
    return demo && ["B2","U3","Q1"].includes(code) ? code+" · "+t("po"+code) : code;
  }
  function balances(values:Report["values"]) {
    return values.filter(v=>v.converted===converted).map(v=>
      <section className="po-money" key={v.currency}>
        <strong>{v.currency}</strong>
        <div>
          <span>{t("poOrdered")}<b>{decimal(v.amount,2)}</b></span>
          <span>{t("poReceived")}<b>{v.fulfilled===null?"—":decimal(v.fulfilled,2)}</b></span>
          <span>{t("poOutstanding")}<b>{v.outstanding===null?"—":decimal(v.outstanding,2)}</b></span>
        </div>
      </section>);
  }
  return <section className="workspace order-book" aria-busy={busy}>
    {!order&&(focus||withoutItem||family||category||sub||treeParent||context.currency)&&<div className="order-context"><strong>{label||(focus&&t(focus.kind)+" \u00b7 "+focus.code)}</strong>
      <button disabled={busy} onClick={()=>tools.explore({})}><RotateCcw size={15}/>{t("allOrders18")}</button></div>}
    {!book && !busy && !issue && <p>{t("poPick")}</p>}
    {issue && <button disabled={busy} role="alert" onClick={()=>load(book?{...book.filter,page:1}:start)}>{t(issue)} · {t("refreshData")}</button>}
    {busy && <Loading compact={!!book}/>}
    {book && <>
      {demo && <strong className="po-demo">{t("poSample")}</strong>}
      {demo && !order && <button className="po-field" aria-pressed={!!scenario} disabled={busy}
        onClick={()=>change({scenario:!scenario,alert:"all",priceCheck:"all"})}>{t("poField")}</button>}
      {scenario && <aside className="po-scenario">
        <small>{t("poScenario")}</small>
        {!order && <select aria-label={t("poAlerts")} disabled={busy} value={book.filter.alert}
          onChange={e=>change({alert:e.target.value as OrderFilter["alert"]})}>
          <option value="all">{t("poEvery")}</option>
          <option value="late">{t("poLate")}</option>
        </select>}
      </aside>}
      {order ? <>
        <button disabled={busy} onClick={()=>load(back ?? empty)}><ChevronLeft size={17}/>{t("poResults")}</button>
        <h3>{order.source} · {order.number}</h3>
        <small>{t("poComplete")}</small>
      </> : <>
        <form onSubmit={e=>{e.preventDefault();change({});}}>
          <input disabled={busy} type="search" maxLength={200} aria-label={t("poFind")}
            placeholder={t("poFind")} value={query} onChange={e=>type(e.target.value)}/>
          <button disabled={busy} aria-label={t("search")}><Search size={16}/></button>
        </form>
        <div className="po-tools">
          <label><Coins/><select aria-label={t("rateCurrency")} disabled={busy} value={book.filter.currency} onChange={e=>change({currency:e.target.value})}>
            <option value="">{t("poFxShort")}</option>{book.currencies.map(c=><option key={c}>{c}</option>)}
          </select></label>
        <label><Tags/><select className="price-check" aria-label={t("ppvTitle")} disabled={busy}
          value={book.filter.priceCheck} onChange={e=>change({priceCheck:e.target.value as OrderFilter["priceCheck"]})}>
          {["all","variance","above","below","equal","unknown"].map(k=>
            <option key={k} value={k}>{t("ppv_"+k)}</option>)}
        </select></label>
        <label><PackageCheck/><select className="receipt-filter" aria-label={t("receiptState")} disabled={busy}
          value={book.filter.delivery ?? "all"} onChange={e=>change({delivery:e.target.value as OrderFilter["delivery"]})}>
          {["all","open","none","partial","complete","excess","review"].map(k=>
            <option key={k} value={k}>{t(k==="all"?"poReceiptShort":"receipt_"+k)}</option>)}
        </select></label>
        <label><Link2/><select aria-label={t("poMatch")} disabled={busy} value={book.filter.status}
          onChange={e=>change({status:e.target.value as OrderFilter["status"]})}>
          {["all","missing","unlinked"].map(k=><option key={k} value={k}>{t(k==="all"?"poActiveShort":"po_"+k)}</option>)}
        </select></label>
        <button title={t("poReset")} aria-label={t("poReset")} disabled={busy} onClick={()=>load({...empty,year:start.year,scenario})}><RotateCcw size={16}/></button>
        </div>
      </>}
      <div className="po-summary">
        <small>{t("orders")} · {book.orders} &nbsp; {t("orderLines")} · {book.lines}</small>
        {book.lines>0 && <details><summary>{t("poNative")} / {t("poBase")} {book.base}</summary>
          <div className="po-tabs">
            <button aria-pressed={!converted} onClick={()=>setConsolidate(false)}>{t("poNative")}</button>
            <button disabled={!book.canConvert} aria-pressed={converted} onClick={()=>setConsolidate(true)}>
              {t("poBase")} {book.base}
            </button>
          </div>
          {balances(book.values)}
          <small>{t(converted?book.erp?"poExport":book.filter.valuation==="erp"?"spIncomplete":"poAnnual":book.canConvert?"poScope":book.filter.valuation==="erp"?"poErpMissing":"poNoFx")} {t("poValuation")}</small>
        </details>}
      </div>
      {!!book.lines && <details className="ppv-panel">
        <summary>{t("ppvTitle")} · {book.values.filter(v=>!v.converted).reduce((n,v)=>n+Number(v.checked),0)} / {book.lines}</summary>
        {book.values.filter(v=>v.converted===converted).map(v=>
          <div className="po-money" key={v.currency}>
            <strong>{v.currency} · {t("ppvCount")} {v.checked} / {v.lines}</strong>
            {v.checked>0 && <div>
              <span>{t("ppvCost")}<b>{signed(v.above)}</b></span>
              <span>{t("ppvBenefit")}<b>{signed(v.below)}</b></span>
              <span>{t("ppvNet")}<b>{signed(v.delta)}</b></span>
            </div>}
          </div>)}
        <small>{t(scenario?"ppvDemo":"ppvNote")}</small>
      </details>}
      {selected!==undefined && <button className="dept-clear" disabled={busy}
        onClick={()=>change({department:undefined})}>
        <ChevronLeft size={16}/>{t("poAllDepts")} · {departmentName(selected)}
      </button>}
      {!!book.lines && <details className="po-departments">
        <summary>{t("poDepts")} ({book.departments.length})</summary>
        <small>{t("poUsage")}</small>
        {book.departments.map(d=><section className="dept-row" key={d.code}>
          {!order && selected===undefined ?
            <button disabled={busy} onClick={()=>change({department:d.code})}>
              {departmentName(d.code)} <ChevronRight size={16}/>
            </button> : <strong>{departmentName(d.code)}</strong>}
          <small>{t("qtyOrdered")} · {d.quantities.map(q=>decimal(q.ordered)+" "+q.unit).join(" · ")}</small>
          {balances(d.values)}
        </section>)}
      </details>}
      {book.quantities.map(q=><section className="qty-balance" key={q.unit}>
        <strong>{t("qtyTitle")} · {q.unit}</strong>
        <div>
          <span>{t("qtyOrdered")}<b>{decimal(q.ordered)}</b></span>
          <span>{t("poReceipts")}<b>{q.received===null?"—":decimal(q.received)}</b></span>
          <span>{t("qtyOpen")}<b>{q.remaining===null?"—":decimal(q.remaining)}</b></span>
        </div>
        {q.review>0 ? <small>{q.review} · {t("qtyCheck")}</small> :
          Number(q.excess)>0 && <small>{t("qtyExcess")} · {decimal(q.excess!)} {q.unit}</small>}
      </section>)}
      {!!book.lines && <small>{t("qtyNote")}</small>}
      {!book.lines && <p>{t("poNone")}</p>}
      <div key={JSON.stringify({...book.filter,page:1})} className="po-list">
        {book.rows.map(r=><details key={r.id} open={order ? true : undefined}>
          <summary>
            <b>{r.number} / {String(r.line).padStart(5,"0")}</b> · {fr?r.date.split("-").reverse().join("/"):r.date}
            <span>{r.supplier} · {r.site}</span>
            <span>{r.description || r.name || r.raw || "—"}</span>
            {r.projectNo&&<small>{t("field_projectNo")} · {r.projectNo}</small>}
            {r.infoRecord&&<small>{t("field_infoRecord")} · {r.infoRecord}</small>}
            {!r.raw?.trim() && <small>{t("po_missing")}</small>}
            <strong>{decimal(r.qty)} {r.unit} · {converted&&r.convertedAmount!=null?decimal(r.convertedAmount,2)+" "+book.base:decimal(r.amount,2)+" "+r.currency}</strong>
            {converted&&r.currency!==book.base&&<small>{t("poNative")} · {decimal(r.amount,2)} {r.currency}</small>}
            <small className="receipt-state" data-state={r.state}>
              {t("receipt_"+r.state)}
              {r.remaining!==null && Number(r.remaining)>0 && " · "+t("qtyOpen")+" "+decimal(r.remaining)+" "+r.unit}
              {r.state==="excess" && r.excess!==null && " · +"+decimal(r.excess)+" "+r.unit}
            </small>
            {r.late && <small className="po-alert">{t("poLate")} · {fr?r.due?.split("-").reverse().join("/"):r.due}</small>}
            {r.variance && Number(r.variance)!==0 && <small className="po-alert">
              {t("ppvImpact")} · {signed(r.impact)} {r.currency} · {signed(r.percent)} %
            </small>}
          </summary>
          {tools&&!demo&&r.code&&<button className="po-open" disabled={busy||tools.busy} onClick={()=>tools.jump({kind:"item",code:r.code!},!!r.archived)}>
            {r.code} · {r.name}<ArrowUpRight size={16}/></button>}
          <dl>
            <dt>{t("poDept")}</dt><dd>{departmentName(r.department)}</dd>
            <dt>ERP</dt><dd>{r.source}</dd>
            <dt>{t("supplier")}</dt><dd>{r.vendor} · {r.supplier}</dd>
            <dt>{t("poRaw")}</dt><dd>{r.raw || "—"}</dd>
            <dt>{t("poMapped")}</dt><dd>{r.code ? r.code+" · "+r.name : t("po_unlinked")}</dd>
            <dt>{t("poPrice")}</dt><dd>{r.price ? decimal(r.price)+" "+r.currency+" / "+r.per+" "+r.uom : "—"}</dd>
            {r.erpOpen!==null && <><dt>{t("batch_book")} · {r.erpDate}</dt><dd>{decimal(r.erpOpen)} {r.unit}</dd></>}
            {(["acceptedOn","statisticalOn","deliveredOn"] as const).map(field=>r[field]&&<Fragment key={field}><dt>{t("field_"+field)}</dt><dd>{fr?r[field].split("-").reverse().join("/"):r[field]}</dd></Fragment>)}
            {r.due && <><dt>{t("poDue")}</dt><dd>{fr?r.due.split("-").reverse().join("/"):r.due}</dd></>}
            {r.reason && <><dt>{t("ppv_unknown")}</dt><dd>{t("ppv_"+r.reason)}</dd></>}
            {r.reference && r.variance && <>
              {r.revision!==null && <><dt>{t("ppvRevision")}</dt><dd>{r.revision}</dd></>}
              <dt>{t("ppvImpact")}</dt><dd>{signed(r.impact)} {r.currency} · {signed(r.percent)} %</dd>
              <dt>{t("poRef")}</dt><dd>{decimal(r.reference,2)} {r.currency} / {r.per} {r.uom}</dd>
              <dt>{t("poDelta")}</dt><dd>{Number(r.variance)>0?"+":""}{decimal(r.variance,2)} {r.currency} / {r.per} {r.uom}</dd>
            </>}
            <dt>{t("poReceipts")}</dt><dd>{r.receipts.map(g=>decimal(g.qty)+" "+g.unit).join(" · ") || "—"}</dd>
            <dt>{t("qtyOpen")}</dt><dd>{r.remaining===null?"—":decimal(r.remaining)+" "+r.unit}</dd>
          </dl>
          {!r.raw?.trim() && <ItemMatch key={organization+r.id+String(demo)+r.code} line={r.id}
            demo={demo} organization={organization} expectedUser={expectedUser}
            refresh={()=>load({...book.filter,page:1})}/>}
          {r.state==="review" && <p>{t("qtyCheck")}</p>}
          {!order && <button className="po-open" disabled={busy} onClick={()=>{
            remember({...book.filter,page:1});void load({...empty,scenario,order:{source:r.source,number:r.number}});
          }}>{t("poOpen")}<ChevronRight size={16}/></button>}
        </details>)}
      </div>
      {book.filter.page<book.pages&&<More shown={book.rows.length} total={book.lines} error={!!issue} disabled={busy}
        load={()=>load({...book.filter,page:book.filter.page+1},demo,true)}/>}
    </>}
  </section>;
}
