import { DeskTools, SpendView, StarButton } from "./DeskTools";
import { Sourcing } from "./Sourcing";
import { SupplierPeople } from "./SupplierPeople";
import { useState, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Archive, ChevronLeft, ChevronRight, Pencil, RotateCcw, Search } from "lucide-react";
import type { Overview } from "../db/workspace";
import type { Edit, Filter, Supplier } from "../db/supplier-directory";

export type DirectoryActions = {
  busy:boolean; organization:string; expectedUser:string;
  search:(filter:Filter)=>void;
  edit?:(change:Edit)=>Promise<string | void>;
};

export function SupplierDirectory({data, actions}: {data: Overview["supplier"]; actions:DirectoryActions}) {
  const { t } = useTranslation();
  const {target:initialCode} = useContext(DeskTools);
  const { filter, rows, pages, matches } = data;
  const {search, edit, organization, expectedUser} = actions;
  const [loading,lock] = useState(false);
  const busy = actions.busy || loading;
  const [query, type] = useState(filter.query);
  const [record, select] = useState<Supplier|undefined>(()=>rows.find(r=>r.code===initialCode));
  const [operation, setOperation] = useState<Edit["operation"]>();
  const [name, rename] = useState("");
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  function reset() { select(undefined); setOperation(undefined); fail(""); notify(""); }
  function find(next:Partial<Filter>) {
    reset();
    const params = {...filter,page:1,...next};
    type(params.query);
    search(params);
  }
  async function save() {
    if (!edit || !record || !operation || busy) return;
    const target = {code:record.code,revision:record.revision};
    const issue = await edit(operation === "rename" ? {...target,operation,name} : {...target,operation});
    if (issue) { fail(issue); return; }
    reset();
    notify(t("done_"+operation) + " · " + record.code);
  }
  if (record) {
    const current = rows.find(row=>row.code===record.code);
    const stale = current?.revision !== record.revision || error === "supplierConflict";
    return <section className="supplier-detail">
      <button disabled={busy} onClick={reset}><ChevronLeft size={17}/>{t("supplier")}</button>
      <small>{record.code} · {t(record.archived ? "archivedSup" : "activeSup")}</small>
      <h2>{record.name}</h2>
      <div className="supplier-stats">
        <span>{t("linkedItems")} <b>{record.articles}</b></span>
        <span>{t("linkedOrders")} <b>{record.orders}</b></span>
      </div>
      {!stale && !operation && <SpendView focus={{kind:"supplier",code:record.code}}/>}
      {!stale && !operation && <Sourcing key={"sources-"+expectedUser} side="supplier" code={record.code}
        organization={organization} expectedUser={expectedUser} busy={busy}/>}
      {!stale && !operation && <SupplierPeople key={expectedUser} record={record}
        organization={organization} expectedUser={expectedUser} writable={!!edit} busy={busy} lock={lock}/>}
      {stale ? <>
        <strong role="alert">{t("supplierConflict")}</strong>
        <button disabled={busy} onClick={()=>find(filter)}>{t("refreshData")}</button>
      </> : edit && (operation ? <>
        {operation === "rename" ? <label>{t("supplierName")}
          <input value={name} maxLength={200} disabled={busy} onChange={e=>{rename(e.target.value);fail("");}}/>
        </label> : <p>{t(operation+"Note")}</p>}
        {error && <strong role="alert">{t(error)}</strong>}
        <button className="primary" disabled={busy || (operation==="rename" && (!name.trim() || name.trim()===record.name))}
          onClick={save}>{t("confirm_"+operation)}</button>
        <button disabled={busy} onClick={()=>{setOperation(undefined);fail("");}}>{t("cancel")}</button>
      </> : <>
        {!record.archived && <button className="primary" disabled={busy}
          onClick={()=>{rename(record.name);setOperation("rename");}}><Pencil size={16}/>{t("renameSup")}</button>}
        <button disabled={busy} onClick={()=>setOperation(record.archived?"restore":"archive")}>
          {record.archived ? <RotateCcw size={16}/> : <Archive size={16}/>}
          {t(record.archived?"restoreSup":"archiveSup")}
        </button>
      </>)}
    </section>;
  }
  return <section className="supplier-directory">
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
    {rows.map(row=><div className="star-row" key={row.code}><StarButton kind="supplier" code={row.code}/><button disabled={busy} className="directory-row" onClick={()=>select(row)}>
      <b>{row.code}</b><span>{row.name}</span><ChevronRight size={17}/>
    </button></div>)}
    {!rows.length && <p>{t(filter.query?"noMatchSup":filter.archived?"noArchiveSup":"empty_supplier")}</p>}
    {pages>1 && <div className="supplier-pages">
      <button disabled={busy || filter.page===1} title={t("prevSup")} onClick={()=>find({page:filter.page-1})}><ChevronLeft/></button>
      <span>{filter.page} / {pages}</span>
      <button disabled={busy || filter.page===pages} title={t("nextSup")} onClick={()=>find({page:filter.page+1})}><ChevronRight/></button>
    </div>}
  </section>;
}
