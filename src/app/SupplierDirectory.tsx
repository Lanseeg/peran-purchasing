import {phonesOf} from "./phone-numbers";
import {createPortal} from "react-dom";
import {PhoneField} from "./PhoneField";
import {SupplierMetrics,SupplierQualifications} from "./CardMetrics";
import {More,useDirectory,useListPosition} from "./Progressive";
import {SupplierReview} from "./SupplierReview";
import { DeskTools, SpendView, StarButton } from "./DeskTools";
import { Sourcing } from "./Sourcing";
import { SupplierPeople } from "./SupplierPeople";
import { useState, useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Archive, House, ChevronRight, Pencil, RotateCcw, Search } from "lucide-react";
import type { Overview } from "../db/workspace";
import type { Bulk, Edit, Filter, Supplier } from "../db/supplier-directory";

export type DirectoryActions = {
  busy:boolean; organization:string; expectedUser:string;
  search:(filter:Filter)=>void;
  edit?:(change:Edit|Bulk)=>Promise<string | void>;
};

type DirectoryProps={data:Overview["supplier"];actions:DirectoryActions};

// Searches and chart selections belong to this frame, never to the workspace filter.
export function SupplierDirectory({data,actions}:DirectoryProps){
  const tools=useContext(DeskTools);
  const {t}=useTranslation();
  const {organization,expectedUser}=actions;
  const [request,search]=useState<{filter:Filter;target?:string}>(()=>tools.comparison?
    {filter:{query:"",archived:false,page:1}}:{filter:data.filter,target:tools.target});
  const [result,set]=useState<{page:typeof data;target?:string}>();
  const [issue,fail]=useState(false);
  const [loading,wait]=useState(false);
  const {filter,target}=request;
  const shared=data.filter.query===filter.query&&data.filter.archived===filter.archived&&data.filter.page===filter.page;
  useEffect(()=>{
    fail(false);
    if(shared){set({page:data,target});wait(false);return;}
    const controller=new AbortController();
    wait(true);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({action:"directory",kind:"supplier",organization,expectedUser,filter})})
      .then(async response=>{
        if(!response.ok)throw Error();
        const page=await response.json();
        if(!controller.signal.aborted)set({page,target});
      }).catch(()=>{if(!controller.signal.aborted)fail(true);})
      .finally(()=>{if(!controller.signal.aborted)wait(false);});
    return ()=>controller.abort();
  },[request,shared,data,organization,expectedUser,filter,target]);
  const current=shared?{page:data,target}:result;
  return <DeskTools.Provider value={{...tools,target:current?.target,
    jump:(entry,archived=false)=>entry.kind==="supplier"?
      search({filter:{query:entry.code,archived,page:1},target:entry.code}):tools.jump(entry,archived)}}>
    {issue&&<button role="alert" onClick={()=>search({...request})}>{t("orgUnavailable")} {"\u00b7"} {t("refreshData")}</button>}
    {current?<SupplierList key={current.target??""} data={current.page}
      actions={{...actions,busy:actions.busy||loading,search:filter=>search({filter})}}/>:
      !issue&&<div role="status">{t("poLoading")}</div>}
  </DeskTools.Provider>;
}

function SupplierList({data, actions}:DirectoryProps) {
  const { t } = useTranslation();
  const {target:initialCode,supplierBar} = useContext(DeskTools);
  const {filter,matches}=data;
  const {rows,loading:appending,failed,load}=useDirectory("supplier",data,actions.organization,actions.expectedUser);
  const {search, edit, organization, expectedUser} = actions;
  const [loading,lock] = useState(false);
  const busy = actions.busy || loading;
  const [query, type] = useState(filter.query);
  const [record, select] = useState<Supplier|undefined>(()=>rows.find(r=>r.code===initialCode));
  const {panel,remember}=useListPosition(data,!!record);
  const [operation, setOperation] = useState<Edit["operation"]>();
  const [phones,setPhones]=useState<string[]>([]);
  const [name, rename] = useState("");
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [picked,pick]=useState<Supplier[]>([]);
  const [confirm,ask]=useState(false);
  const multiple=!!edit && !filter.archived && rows.length>0;
  async function archive(){
    if(!edit || busy || !picked.length) return;
    const issue=await edit({operation:"archiveMany",rows:picked.map(({code,revision})=>({code,revision}))});
    if(issue){fail(issue);ask(false);pick([]);return;}
    reset();notify(t("done_archive")+" · "+picked.length);
  }
  function reset() { pick([]);ask(false); select(undefined); setOperation(undefined); fail(""); notify(""); }
  function find(next:Partial<Filter>) {
    reset();
    const params = {...filter,page:1,...next};
    type(params.query);
    search(params);
  }
  async function save() {
    if (!edit || !record || !operation || busy) return;
    const target = {code:record.code,revision:record.revision};
    const issue = await edit(operation === "rename" ? {...target,operation,name,phone:phones[0]??"",extraPhones:phones.length>1||record.extraPhones?.length?phones.slice(1):undefined} : {...target,operation});
    if (issue) { fail(issue); return; }
    reset();
    notify(t("done_"+operation) + " · " + record.code);
  }
  if (record) {
    const current = rows.find(row=>row.code===record.code);
    const stale = current?.revision !== record.revision || error === "supplierConflict";
    return <section ref={panel} className="supplier-detail">
      {supplierBar&&createPortal(<button className="supplier-home" title={t("supplierHome")} aria-label={t("supplierHome")} disabled={busy} onClick={reset}><House size={17}/></button>,supplierBar)}
      {(stale||operation)&&<small>{record.code} · {t(record.archived ? "archivedSup" : "activeSup")}</small>}
      {(stale||operation)&&<h2>{record.name}</h2>}
      {!stale && !operation && <SupplierPeople key={record.code+expectedUser} record={record}
        organization={organization} expectedUser={expectedUser} writable={!!edit} busy={busy} lock={lock}/>}
      <div className="supplier-stats">
        <span>{t("linkedItems")} <b>{record.articles}</b></span>
        <span>{t("linkedOrders")} <b>{record.orders}</b></span>
      </div>
      {!stale&&!operation&&<><SupplierMetrics key={record.code} code={record.code}/><SupplierQualifications writable={!!edit&&!record.archived} code={record.code}/></>}
      {!stale && !operation && <SupplierReview key={JSON.stringify([expectedUser,record.code])}
        organization={organization} expectedUser={expectedUser} code={record.code} writable={!!edit&&!record.archived} busy={busy}/>}
      {!stale && !operation && <SpendView focus={{kind:"supplier",code:record.code}}/>}
      {!stale && !operation && <Sourcing key={"sources-"+expectedUser} side="supplier" code={record.code}
        organization={organization} expectedUser={expectedUser} busy={busy}/>}
      {stale ? <>
        <strong role="alert">{t("supplierConflict")}</strong>
        <button disabled={busy} onClick={()=>find(filter)}>{t("refreshData")}</button>
      </> : edit && (operation ? <>
        {operation === "rename" ? <><label>{t("supplierName")}
          <input value={name} maxLength={200} disabled={busy} onChange={e=>{rename(e.target.value);fail("");}}/>
        </label><PhoneField values={phonesOf(record)} change={setPhones}/></> : <p>{t(operation+"Note")}</p>}
        {error && <strong role="alert">{t(error)}</strong>}
        <button className="primary" disabled={busy || (operation==="rename" && (!name.trim() || name.trim()===record.name&&JSON.stringify(phones)===JSON.stringify(phonesOf(record))))}
          onClick={save}>{t("confirm_"+operation)}</button>
        <button disabled={busy} onClick={()=>{setOperation(undefined);fail("");}}>{t("cancel")}</button>
      </> : <>
        {!record.archived && <button className="primary" disabled={busy}
          onClick={()=>{setPhones(phonesOf(record));rename(record.name);setOperation("rename");}}><Pencil size={16}/>{t("renameSup")}</button>}
        <button disabled={busy} onClick={()=>setOperation(record.archived?"restore":"archive")}>
          {record.archived ? <RotateCcw size={16}/> : <Archive size={16}/>}
          {t(record.archived?"restoreSup":"archiveSup")}
        </button>
      </>)}
    </section>;
  }
  return <section ref={panel} className="supplier-directory">
    {!filter.archived&&!filter.query&&<SupplierMetrics/>}
    <form onSubmit={e=>{e.preventDefault();find({query:query.trim()});}}>
      <input aria-label={t("searchSup")} placeholder={t("searchSup")} maxLength={200}
        value={query} onChange={e=>type(e.target.value)} />
      <button type="submit" disabled={busy} title={t("search")}><Search size={18}/></button>
    </form>
    <div className="supplier-filters">
      {[false,true].map(archived=><button key={String(archived)} aria-pressed={archived===filter.archived}
        disabled={busy} onClick={()=>find({archived,query:query.trim()})}>{t(archived?"archivedSup":"activeSup")}</button>)}
      <small>{matches}</small>
    </div>
    {notice && <p role="status">{notice}</p>}
    {filter.query && <button disabled={busy} onClick={()=>find({query:""})}>{t("clearSearch")} · {filter.query}</button>}
    {error && <button role="alert" onClick={()=>find(filter)}>{t(error)} · {t("refreshData")}</button>}
    {multiple && <div className="bulk-tools">
      {confirm ? <>
        <strong>{t("archiveSup")} · {picked.length}</strong><small>{picked.map(r=>r.code).join(", ")} · {t("archiveNote")}</small>
        <button disabled={busy} onClick={()=>ask(false)}>{t("cancel")}</button>
        <button className="primary" disabled={busy} onClick={archive}>{t("confirm_archive")}</button>
      </>:<>
        <button disabled={busy} onClick={()=>pick(picked.length?[]:rows.slice(0,25))}>{t(picked.length?"unpick":"pickPage")} · {picked.length||Math.min(rows.length,25)}</button>
        {picked.length>0 && <button disabled={busy} onClick={()=>ask(true)}><Archive size={16}/>{t("archiveSup")} · {picked.length}</button>}
      </>}
    </div>}
    {rows.map(row=><div className={multiple?"star-row pick-row":"star-row"} key={row.code}>
      {multiple && <input type="checkbox" aria-label={row.code+" · "+row.name} disabled={busy||confirm||(picked.length>=25&&!picked.some(r=>r.code===row.code))}
        checked={picked.some(r=>r.code===row.code)} onChange={e=>pick(e.target.checked?[...picked,row]:picked.filter(r=>r.code!==row.code))}/>}
      <StarButton kind="supplier" code={row.code}/><button disabled={busy} className="directory-row" onClick={()=>{remember();reset();select(row);}}>
      <b>{row.code}</b><span>{row.name}</span><ChevronRight size={17}/>
    </button></div>)}
    {!rows.length && <p>{t(filter.query?"noMatchSup":filter.archived?"noArchiveSup":"empty_supplier")}</p>}
    <More shown={rows.length} total={matches} disabled={busy||appending} error={failed}
      load={failed?()=>find({query:filter.query}):load}/>
  </section>;
}
