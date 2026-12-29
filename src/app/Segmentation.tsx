import {GroupDestinations} from "./GroupDestinations";
import {FamilyTree} from "./FamilyTree";
import {Network} from "lucide-react";
import {WindowTrail} from "./WindowTrail";
import {FamilySpend} from "./FamilySpend";
import {createPortal} from "react-dom";
import {ClassificationRules} from "./SpendDetails";
import {unclassifiedLines} from "./spend-classification";
import { DeskTools } from "./DeskTools";
import { useContext, useState } from "react";
import { ChartNoAxesCombined, ClipboardList, ChevronRight, House, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Level, Segment, SegmentChange } from "../db/segments";

export type Classify = (change:SegmentChange)=>Promise<string|void>;
type Props = {nodes:Segment[];total:number;activeLines:number;busy:boolean;save?:Classify;refresh:()=>void};
const levels:Level[] = ["family","category","sub"];
const labels = ["familyLevel","categoryLevel","subLevel"];
const additions = ["newFamily","newCategory","newSub"];

export function Segmentation({nodes,total,activeLines,busy,save,refresh}:Props) {
  const {analyse,currency,list,trail:bar,organization,expectedUser,explore,classifyPending} = useContext(DeskTools);
  const [tree,toggleTree]=useState(false);
  const [target,move]=useState("");
  const [tab,setTab]=useState("catalog");
  const rules=tab==="rules";
  const showRules=(on:boolean)=>setTab(on?"rules":"catalog");
  const pending=unclassifiedLines(nodes,activeLines);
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
    move(row?.parent??"");
    type(row?.name ?? ""); edit(row ?? "create"); fail(""); notify("");
  }
  async function submit() {
    if (!save || !draft || busy || !name.trim()) return;
    const base = {name:name.trim(),level:levels[depth],parent};
    const error = await save(draft==="create" ? {...base,operation:"create"} :
      {...base,parent:target||null,operation:target!==(parent??"")?"move":"rename",id:draft.id,revision:draft.revision});
    if (error) { fail(error); return; }
    const next=nodes.find(n=>n.id===target);
    navigate(draft!=="create"&&next?[...(next.parent?[next.parent]:[]),next.id]:path);
    notify(base.name);
  }

  function orders(n:Segment){
    explore({label:n.name,[n.level]:n.id});
  }
  const current=trail.at(-1);
  const crumbs=<WindowTrail labels={trail.map(n=>n?.name??"")} disabled={busy||!!draft}
    visit={i=>navigate(path.slice(0,i+1))}
    home={<button title={t("familyHome")} aria-label={t("familyHome")} disabled={busy||!!draft} aria-current={!depth?"page":undefined} onClick={()=>navigate([])}>
      <House size={16}/></button>}/>;
  const tabs=<>
    <div className="tree-tools">
      <button title={t("familyTree")} aria-label={t("familyTree")} aria-expanded={tree} disabled={busy||!!draft} onClick={()=>toggleTree(!tree)}><Network size={19}/></button>
      {tree&&<small>{t(save?"treeHelp":"familyTree")}</small>}
    </div>
    {tree&&<FamilyTree nodes={nodes} busy={busy||!!draft} active={current?.id} save={save} moved={()=>{showRules(false);navigate([]);}}
      visit={n=>{
        showRules(false);
        if(n.level==="sub")return !n.items&&n.lines?analyse(n):list(n.id);
        navigate(n.parent?[n.parent,n.id]:[n.id]);
      }}/>}
    <div className="family-tabs">
    <button aria-pressed={tab==="catalog"} onClick={()=>showRules(false)}>{t("catalogLabel")}</button>
    <button aria-pressed={tab==="groups"} disabled={busy||!!draft} onClick={()=>setTab("groups")}>{t("groupLinks25")}</button>
    <button aria-pressed={rules} disabled={busy||!!draft} onClick={()=>showRules(true)}>{t("classificationTab")} ({pending})</button>
  </div></>;
  if(tab==="groups")return <section className="segments">
    {tabs}<GroupDestinations organization={organization} expectedUser={expectedUser} nodes={nodes} refresh={refresh}/>
  </section>;
  if(rules)return <section className="segments">
    {tabs}
    <div className="pp-pending">
      <strong>{t("spPending")} · {pending.toLocaleString(i18n.language)}</strong>
      <small>{t("spHelp")}</small>
      {pending>0 && <button className="primary" onClick={classifyPending}>{t("openPending")}</button>}
    </div>
    <ClassificationRules organization={organization} expectedUser={expectedUser} nodes={nodes} refresh={refresh}/>
  </section>;
  return <section className="segments">
    {bar?createPortal(crumbs,bar):crumbs}
    {tabs}
    <small>{t("catalogGuide25")}</small>
    <div className="segment-summary">
      {!depth&&<span>{t("categories23")} <b>{nodes.filter(n=>n.level==="category"&&n.archived===archived).length}</b></span>}
      <span>{t(labels[depth])} <b>{activeRows.length}</b></span>
      <span>{t("linkedItems")} <b>{count}</b></span>
      {!depth && !archived && <span>{t("spItems")} <b>{total-rows.reduce((sum,n)=>sum+n.items,0)}</b></span>}
      {!archived && <FamilySpend key={currency+parent} node={current} nodes={nodes}/>}
      {current && <button className="segment-edit" disabled={busy||!!draft} title={t("poBook")} aria-label={t("poBook")} onClick={()=>orders(current)}>
        <ClipboardList size={16}/>
      </button>}
    </div>
    {depth===2 && <small>{t("pathHelp")}</small>}
    {notice && <small role="status">{t("segmentSaved")} · {notice}</small>}
    <div className="family-actions">
    <button className="archive-entry" disabled={busy||!!draft} onClick={()=>{archive(!archived);filter("");}}>
      {t(archived?"showActive":"showArchived")}</button>
    {save&&!archived&&!draft&&<button className="primary" disabled={busy} onClick={()=>start()}><Plus size={16}/>{t(additions[depth])}</button>}
    </div>
    {!draft && issue && <strong role="alert">{t(issue)}</strong>}
    {save && !archived && draft && <form onSubmit={e=>{e.preventDefault();void submit();}}>
      <strong>{t(draft==="create"?additions[depth]:"editEntry")}{draft!=="create" && " · "+draft.name}</strong>
      {draft!=="create"&&depth>0&&<label>{t("parentBranch")}<select disabled={busy} value={target} onChange={e=>move(e.target.value)}>
        {nodes.filter(n=>n.level===levels[depth-1]&&!n.archived&&(!n.parent||nodes.some(f=>f.id===n.parent&&!f.archived))).map(n=>
          <option value={n.id} key={n.id}>{n.parent?nodes.find(f=>f.id===n.parent)?.name+" / ":""}{n.name}</option>)}
      </select></label>}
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
    </form>}
    {!!rows.length && <input type="search" aria-label={t("segmentSearch")} placeholder={t("segmentSearch")}
      disabled={!!draft} value={query} onChange={e=>filter(e.target.value)}/>}
    {!visible.length && !draft && <p>{t(rows.length?"segmentNone":"segmentEmpty")}</p>}
    {visible.map(n=>{
      const content = <><strong>{n.name}</strong>{!!n.sources?.length&&<small>{n.sources.join(" · ")}</small>}<small>{t("linkedItems")} · {n.items}{n.lines!==undefined&&<> · {t("orderLines")} · {n.lines}</>}</small></>;
      return <div key={n.id} className="segment-row">
        {archived?<span className="segment-label">{content}</span>:depth<2 ? <button className="segment-label" disabled={busy || !!draft}
          onClick={()=>navigate([...path,n.id])}>{content}<ChevronRight size={18}/></button> :
          <button className="segment-label" disabled={busy || !!draft} onClick={()=>!n.items&&n.lines?analyse(n):list(n.id)}>
            {content}<ChevronRight size={18}/></button>}
        {n.level==="sub" && !!n.lines && <button className="segment-edit" disabled={busy||!!draft}
          title={t("analyseLines")} aria-label={t("analyseLines")+" "+n.name} onClick={()=>analyse(n)}><ChartNoAxesCombined size={16}/></button>}
        <button className="segment-edit" disabled={busy||!!draft} title={t("poBook")}
          aria-label={t("poBook")+" "+n.name} onClick={()=>orders(n)}><ClipboardList size={16}/></button>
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
