import {Loading} from "./Loading";
import {createPortal} from "react-dom";
import {useEffect} from "react";
import {Archive,House,Pencil,Star,Upload} from "lucide-react";
import {ItemInfoRecords,ItemSpecs,SupplierQualifications} from "./CardMetrics";
import {More,useDirectory,useListPosition} from "./Progressive";
import { DeskTools, SpendView, StarButton } from "./DeskTools";
import { Sourcing } from "./Sourcing";
import { useState, useContext } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Plus, Search } from "lucide-react";
import type { Item, ItemChange, ItemFilter } from "../db/items";
import type { Overview } from "../db/workspace";

export type ItemActions = {
  expectedUser:string;
  search:(filter:ItemFilter)=>void;
  favorite:(codes:string[])=>Promise<string|void>;
  save?:(change:ItemChange)=>Promise<string|void>;
};

type Props={data:Overview;busy:boolean;actions:ItemActions};
const home:ItemFilter={query:"",scope:"",page:1,archived:false};
export function ItemDirectory({data,busy,actions}:Props){
  const tools=useContext(DeskTools);
  const {t}=useTranslation();
  const [filter,search]=useState<ItemFilter>(()=>tools.target?{...home,query:tools.target,archived:!!tools.targetArchived}:tools.comparison?home:data.item.filter);
  const [result,set]=useState<Overview["item"]|undefined>(()=>tools.comparison||tools.target?undefined:data.item);
  const [failed,fail]=useState(false);
  const [loading,wait]=useState(false);
  const shared=filter.query===data.item.filter.query&&filter.scope===data.item.filter.scope&&!!filter.archived===data.item.filter.archived&&filter.page===data.item.filter.page;
  useEffect(()=>{
    fail(false);
    if(shared){set(data.item);wait(false);return;}
    const c=new AbortController();
    wait(true);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
      signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({action:"directory",kind:"item",organization:data.id,expectedUser:actions.expectedUser,filter})})
      .then(async r=>{if(!r.ok)throw Error();const page=await r.json();if(!c.signal.aborted)set(page);})
      .catch(()=>{if(!c.signal.aborted)fail(true);})
      .finally(()=>{if(!c.signal.aborted)wait(false);});
    return ()=>c.abort();
  },[filter,shared,data,actions.expectedUser]);
  const page=shared?data.item:result;
  return <>
    {failed&&<button role="alert" onClick={()=>search({...filter})}>{t("refreshData")}</button>}
    {loading&&page&&<Loading compact/>}
    {page?<ItemPanel data={{...data,item:page}} busy={busy||loading||failed} actions={{...actions,search}}/>:!failed&&<Loading/>}
  </>;
}

function ItemPanel({data,busy,actions}:Props) {
  const {t} = useTranslation();
  const {target,supplierBar,imports} = useContext(DeskTools);
  const {filter,matches}=data.item;
  const {rows,loading:appending,failed,load}=useDirectory("item",data.item,data.id,actions.expectedUser);
  const [query,type] = useState(filter.query);
  const [draft,open] = useState<Item|"new"|undefined>(()=>rows.find(r=>r.code===target));
  const [editing,edit]=useState(false);
  const [selected,pick]=useState<Item[]>([]);
  const [issue,fail] = useState("");
  const [notice,notify] = useState("");
  const {panel,remember}=useListPosition(data.item,!!draft);
  const current = draft==="new" ? undefined : draft;
  const nodes = new Map(data.families.map(n=>[n.id,n]));
  const active=(leaf:typeof data.families[number])=>{
    const parent=nodes.get(leaf.parent!);
    return !leaf.archived && !parent?.archived && !nodes.get(parent?.parent??"")?.archived;
  };
  const paths = new Map(data.families.filter(n=>n.level==="sub").map(leaf=>{
    const category = nodes.get(leaf.parent!);
    const family = nodes.get(category?.parent ?? "");
    return [leaf.id,[family?.name,category?.name,leaf.name].join(" › ")] as const;
  }).sort((a,b)=>a[1].localeCompare(b[1])));
  const options = Array.from(paths,([id,path])=><option disabled={!active(nodes.get(id)!)} key={id} value={id}>{path}</option>);

  function show(row?:Item|"new") { edit(false);open(row); notify(""); fail(""); }
  function find(next:Partial<ItemFilter>) {
    const params = {...filter,page:1,query:query.trim(),...next};
    pick([]);show(); type(params.query); actions.search(params);
  }
  async function submit(form:HTMLFormElement) {
    if (!actions.save || !draft || busy) return;
    const values = new FormData(form);
    const fields = {
      code:current?.code ?? String(values.get("code")).trim(),
      name:String(values.get("name")).trim(),
      sub:String(values.get("sub") || "") || null,
      notes:String(values.get("notes") || "").trim() || null,
    };
    const error = await actions.save(current ?
      {...fields,operation:"edit",id:current.id,revision:current.revision} :
      {...fields,operation:"create"});
    if (error) { fail(error); return; }
    pick([]);show();
    notify(t("articleSaved")+" "+fields.code);
  }
  async function bulk(archive:boolean){
    if(!selected.length||busy)return;
    if(archive&&(!actions.save||!confirm(t("archiveQuestion")+" ("+selected.length+")")))return;
    const error=archive?await actions.save?.({operation:"archiveMany",items:selected.map(({id,revision})=>({id,revision}))})
      :await actions.favorite(selected.map(r=>r.code));
    if(error){fail(error);return;}
    pick([]);fail("");notify(t(archive?"archiveEntry":"addFavorite")+" ("+selected.length+")");
  }
  const archives=t(filter.archived?"showActive":"showArchived");
  const controls=supplierBar&&createPortal(<>
    {actions.save&&<button disabled={busy} title={t("addArticle")} aria-label={t("addArticle")} onClick={()=>show("new")}><Plus size={17}/></button>}
    <button className="supplier-home" disabled={busy} title={archives} aria-label={archives} aria-pressed={!!filter.archived} onClick={()=>find({...home,archived:!filter.archived})}><Archive size={16}/></button>
    <button className="supplier-home" disabled={busy} title={t("itemHome18")} aria-label={t("itemHome18")} onClick={()=>find(home)}><House size={17}/></button>
  </>,supplierBar);
  if (draft) return <section ref={panel} className="item-book">
    {controls}
    <div className="item-head">
      <h2>{current?current.code+" \u00b7 "+current.name:t("addArticle")}</h2>
      {current&&<StarButton kind="item" code={current.code}/>}
      {current&&actions.save&&!current.archived&&!editing&&<button title={t("editItem18")} aria-label={t("editItem18")} onClick={()=>edit(true)}><Pencil size={17}/></button>}
    </div>
    {!current&&imports&&<button className="primary" onClick={imports}><Upload size={16}/>{t("importItems18")}</button>}
    {current&&!editing&&<>
      <small>{current.sub?paths.get(current.sub):t("unclassified")}</small>
      <ItemInfoRecords key={current.id} item={current.id}/>
      {current.notes&&<p>{current.notes}</p>}
      {issue&&<strong role="alert">{t(issue)}</strong>}
    </>}
    {current && actions.save && (editing||current.archived) && <button className="archive-entry" disabled={busy} onClick={async()=>{
      if(!window.confirm(t("archiveQuestion")+" · "+current.code))return;
      const error=await actions.save?.({...current,operation:current.archived?"restore":"archive"});
      if(error)fail(error);else {pick([]);show();}
    }}>{t(current.archived?"restoreEntry":"archiveEntry")}</button>}
    {(!current||editing)&&<form key={current?.id??"create"} onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
      <fieldset disabled={busy || !actions.save || current?.archived}>
        <label>{t("articleRef")}
          <input required name="code" maxLength={80} readOnly={!!current} defaultValue={current?.code}/>
        </label>
        <label>{t("articleDesc")}
          <input required name="name" maxLength={200} defaultValue={current?.name}/>
        </label>
        <label>{t("subLevel")}
          <select name="sub" defaultValue={current?.sub ?? ""}>
            <option value="">{t("unclassified")}</option>{options}
          </select>
        </label>
        {!paths.size && <small>{t("noArticlePaths")}</small>}
        <label>{t("articleNotes")}
          <textarea name="notes" maxLength={2000} rows={4} defaultValue={current?.notes ?? ""}/>
        </label>
      </fieldset>
      {issue && <strong role="alert">{t(issue)}</strong>}
      {issue==="itemConflict" ?
        <button type="button" disabled={busy} onClick={()=>find(filter)}>{t("refreshData")}</button> :
        actions.save && !current?.archived && <button className="primary" disabled={busy} type="submit">{t("saveEntry")}</button>}
      {actions.save && <button type="button" disabled={busy} onClick={()=>show(current)}>{t("cancel")}</button>}
    </form>}
    {current&&!editing&&<SupplierQualifications key={"qual-"+current.id} code={current.code} product writable={!!actions.save&&!current.archived}/>}
    {current&&!editing&&<ItemSpecs key={"spec-"+current.id} item={current.id} writable={!!actions.save&&!current.archived}/>}
    {current && <SpendView focus={{kind:"item",code:current.code}}/>}
    {current && <Sourcing key={actions.expectedUser} side="item" code={current.code}
      organization={data.id} expectedUser={actions.expectedUser} writable={!!actions.save&&!current.archived}
      busy={busy} refresh={()=>actions.search(filter)}/>}
  </section>;

  return <section ref={panel} className="item-book">
    {controls}
    {issue&&<small role="alert">{t(issue)}</small>}
    {filter.archived&&<strong>{t("archivedSup")}</strong>}
    {notice && <small role="status">{notice}</small>}
    <form className="item-query" onSubmit={e=>{e.preventDefault();find({});}}>
      <input type="search" maxLength={200} value={query} disabled={busy} onChange={e=>type(e.target.value)}
        aria-label={t("articleSearch")} placeholder={t("articleSearch")}/>
      <button disabled={busy} aria-label={t("search")}><Search size={18}/></button>
    </form>
    <select aria-label={t("subLevel")} disabled={busy} value={filter.scope}
      onChange={e=>find({scope:e.target.value})}>
      <option value="">{t("allArticles")}</option>
      <option value="none">{t("unclassified")}</option>{options}
    </select>
    <small>{t("item")} · {matches} {!filter.archived && " / "+data.counts.item}</small>
    {(filter.query || filter.scope) && <button disabled={busy} onClick={()=>find({query:"",scope:""})}>
      {t("clearSearch")}
    </button>}
    {!!selected.length&&<div className="item-head selection18">
      <b>{selected.length} / 100</b>
      <button disabled={busy} onClick={()=>bulk(false)}><Star size={16}/>{t("addFavorite")}</button>
      {actions.save&&!filter.archived&&<button disabled={busy} onClick={()=>bulk(true)}><Archive size={16}/>{t("archiveEntry")}</button>}
      <button disabled={busy} onClick={()=>pick([])}>{t("cancel")}</button>
    </div>}
    {rows.map(row=><div className="star-row" key={row.id}>
      <input type="checkbox" aria-label={row.code+" "+row.name} checked={selected.some(r=>r.id===row.id)}
        disabled={busy||selected.length>=100&&!selected.some(r=>r.id===row.id)}
        onChange={e=>pick(e.target.checked?[...selected,row]:selected.filter(r=>r.id!==row.id))}/><StarButton kind="item" code={row.code}/><button className="item-row" disabled={busy} onClick={()=>{remember();show(row);}}>
      <b>{row.code}</b><span>{row.name}</span>
      <small>{row.sub ? paths.get(row.sub) : t("unclassified")}</small><ChevronRight size={17}/>
    </button></div>)}
    {!matches && <p>{t(data.counts.item?"noArticleMatch":"empty_item")}</p>}
    <More shown={rows.length} total={matches} disabled={busy||appending} error={failed}
      load={failed?()=>find({query:filter.query}):load}/>
  </section>;
}
