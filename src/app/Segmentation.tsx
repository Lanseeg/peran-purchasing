import {unclassifiedLines} from "./spend-classification";
import { DeskTools } from "./DeskTools";
import { useContext, useState } from "react";
import { ChevronRight, FolderTree, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Level, Segment, SegmentChange } from "../db/segments";

export type Classify = (change:SegmentChange)=>Promise<string|void>;
type Props = {nodes:Segment[];total:number;activeLines:number;busy:boolean;save?:Classify;refresh:()=>void};
const levels:Level[] = ["family","category","sub"];
const labels = ["familyLevel","categoryLevel","subLevel"];
const additions = ["newFamily","newCategory","newSub"];

export function Segmentation({nodes,total,activeLines,busy,save,refresh}:Props) {
  const {list} = useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const [path,go] = useState<string[]>(()=>{
    const roots=nodes.filter(n=>n.level==="family"&&!n.archived);
    return roots.length===1 && nodes.some(n=>n.parent===roots[0].id&&!n.archived)?[roots[0].id]:[];
  });
  const [draft,edit] = useState<Segment | "create">();
  const [name,type] = useState("");
  const [query,filter] = useState("");
  const [issue,fail] = useState("");
  const [notice,notify] = useState("");
  const depth = path.length;
  const parent = path.at(-1) ?? null;
  const trail = path.map((id,i)=>nodes.find(n=>n.level===levels[i] && n.id===id));
  const rows = nodes.filter(n=>n.level===levels[depth] && n.parent===parent);
  const [archived,archive]=useState(false);
  const activeRows=rows.filter(n=>n.archived===archived);
  const visible = activeRows.filter(n=> n.name.toLowerCase().includes(query.trim().toLowerCase()));
  const count = activeRows.reduce((sum,n)=>sum+n.items,0);

  function navigate(ids:string[]) {
    archive(false);go(ids); edit(undefined); filter(""); fail(""); notify("");
  }
  function start(row?:Segment) {
    type(row?.name ?? ""); edit(row ?? "create"); fail(""); notify("");
  }
  async function submit() {
    if (!save || !draft || busy || !name.trim()) return;
    const base = {name:name.trim(),level:levels[depth],parent};
    const error = await save(draft==="create" ? {...base,operation:"create"} :
      {...base,operation:"rename",id:draft.id,revision:draft.revision});
    if (error) { fail(error); return; }
    navigate(path);
    notify(base.name);
  }

  return <section className="segments">
    <div className="segment-path">
      <button disabled={busy || !!draft} onClick={()=>navigate([])}><FolderTree size={16}/>{t("families")}</button>
      {trail.map((n,i)=><button key={i} disabled={busy || !!draft} onClick={()=>navigate(path.slice(0,i+1))}>
        <ChevronRight size={15}/>{n?.name}
      </button>)}
    </div>
    <div className="segment-summary">
      <span>{t(labels[depth])} <b>{activeRows.length}</b></span>
      <span>{t("linkedItems")} <b>{count}</b></span>
      {!depth && !archived && <span>{t("spItems")} <b>{total-rows.reduce((sum,n)=>sum+n.items,0)}</b></span>}
    </div>
    <div className="pp-pending">
      <strong>{t("spPending")} · {unclassifiedLines(nodes,activeLines).toLocaleString(i18n.language)}</strong>
      <small>{t("spHelp")}</small>
    </div>
    {notice && <small role="status">{t("segmentSaved")} · {notice}</small>}
    <button className="archive-entry" disabled={busy||!!draft} onClick={()=>{archive(!archived);filter("");}}>
      {t(archived?"showActive":"showArchived")}</button>
    {!draft && issue && <strong role="alert">{t(issue)}</strong>}
    {save && !archived && (draft ? <form onSubmit={e=>{e.preventDefault();void submit();}}>
      <strong>{t(draft==="create"?additions[depth]:"editEntry")}{draft!=="create" && " · "+draft.name}</strong>
      <label>{t("segmentName")}
        <input autoFocus required maxLength={200} disabled={busy} value={name}
          onChange={e=>{type(e.target.value);if(issue!=="segmentConflict") fail("");}}/>
      </label>
      {issue && <strong role="alert">{t(issue)}</strong>}
      {issue==="segmentConflict" ?
        <button type="button" disabled={busy} onClick={()=>{navigate(path);refresh();}}>{t("refreshData")}</button> :
        <button className="primary" disabled={busy || !name.trim() || (draft!=="create" && draft.name===name.trim())}>
          {t("saveEntry")}
        </button>}
      <button type="button" disabled={busy} onClick={()=>{edit(undefined);fail("");}}>{t("cancel")}</button>
    </form> : <button className="primary" disabled={busy} onClick={()=>start()}><Plus size={16}/>{t(additions[depth])}</button>)}
    {!!rows.length && <input type="search" aria-label={t("segmentSearch")} placeholder={t("segmentSearch")}
      disabled={!!draft} value={query} onChange={e=>filter(e.target.value)}/>}
    {!visible.length && !draft && <p>{t(rows.length?"segmentNone":"segmentEmpty")}</p>}
    {visible.map(n=>{
      const content = <><strong>{n.name}</strong><small>{t("linkedItems")} · {n.items}{n.lines!==undefined&&<> · {t("orderLines")} · {n.lines}</>}</small></>;
      return <div key={n.id} className="segment-row">
        {archived?<span className="segment-label">{content}</span>:depth<2 ? <button className="segment-label" disabled={busy || !!draft}
          onClick={()=>navigate([...path,n.id])}>{content}<ChevronRight size={18}/></button> :
          <button className="segment-label" disabled={busy || !!draft} onClick={()=>list(n.id)}>
            {content}<ChevronRight size={18}/></button>}
        {save && <button className="archive-entry" disabled={busy||!!draft} onClick={async()=>{
          if(!window.confirm(t(n.archived?"spRestore":"spArchive")+" · "+n.name))return;
          const error=await save({...n,operation:n.archived?"restore":"archive"});
          fail(error||"");
        }}>{t(archived?"restoreEntry":"archiveEntry")}</button>}
        {save && !archived && <button className="segment-edit" disabled={busy || !!draft} onClick={()=>start(n)}
          title={t("spRename")} aria-label={t("spRename")+" "+n.name}><Pencil size={16}/></button>}
      </div>;
    })}
  </section>;
}
