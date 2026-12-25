import {ItemSpecs} from "./CardMetrics";
import {More,useDirectory,useListPosition} from "./Progressive";
import { DeskTools, SpendView, StarButton } from "./DeskTools";
import { Sourcing } from "./Sourcing";
import { useState, useContext } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { Item, ItemChange, ItemFilter } from "../db/items";
import type { Overview } from "../db/workspace";

export type ItemActions = {
  expectedUser:string;
  search:(filter:ItemFilter)=>void;
  save?:(change:ItemChange)=>Promise<string|void>;
};

export function ItemDirectory({data,busy,actions}:{data:Overview;busy:boolean;actions:ItemActions}) {
  const {t} = useTranslation();
  const {target} = useContext(DeskTools);
  const {filter,matches}=data.item;
  const {rows,loading:appending,failed,load}=useDirectory("item",data.item,data.id,actions.expectedUser);
  const [query,type] = useState(filter.query);
  const [draft,open] = useState<Item|"new"|undefined>(()=>rows.find(r=>r.code===target));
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

  function show(row?:Item|"new") { open(row); notify(""); fail(""); }
  function find(next:Partial<ItemFilter>) {
    const params = {...filter,page:1,query:query.trim(),...next};
    show(); type(params.query); actions.search(params);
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
    show();
    notify(fields.code);
  }
  if (draft) return <section ref={panel} className="item-book">
    <button disabled={busy} onClick={()=>show()}><ChevronLeft size={16}/>{t("item")}</button>
    <h2>{current?.code ?? t("addArticle")}</h2>
    {current && actions.save && <button className="archive-entry" disabled={busy} onClick={async()=>{
      if(!window.confirm(t("archiveQuestion")+" · "+current.code))return;
      const error=await actions.save?.({...current,operation:current.archived?"restore":"archive"});
      if(error)fail(error);else show();
    }}>{t(current.archived?"restoreEntry":"archiveEntry")}</button>}
    <form onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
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
      {actions.save && <button type="button" disabled={busy} onClick={()=>show()}>{t("cancel")}</button>}
    </form>
    {current&&<ItemSpecs key={current.id} item={current.id} writable={!!actions.save&&!current.archived}/>}
    {current && <SpendView focus={{kind:"item",code:current.code}}/>}
    {current && <Sourcing key={actions.expectedUser} side="item" code={current.code}
      organization={data.id} expectedUser={actions.expectedUser} writable={!!actions.save&&!current.archived}
      busy={busy} refresh={()=>actions.search(filter)}/>}
  </section>;

  return <section ref={panel} className="item-book">
    <button className="archive-entry" disabled={busy} onClick={()=>find({archived:!filter.archived,scope:"",query:""})}>
      {t(filter.archived?"showActive":"showArchived")}</button>
    {issue && <small role="alert">{t(issue)}</small>}
    {actions.save && !filter.archived && <button className="primary" disabled={busy} onClick={()=>show("new")}>
      <Plus size={16}/>{t("addArticle")}
    </button>}
    {notice && <small role="status">{t("articleSaved")} · {notice}</small>}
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
    {rows.map(row=><div className="star-row" key={row.id}><StarButton kind="item" code={row.code}/><button className="item-row" disabled={busy} onClick={()=>{remember();show(row);}}>
      <b>{row.code}</b><span>{row.name}</span>
      <small>{row.sub ? paths.get(row.sub) : t("unclassified")}</small><ChevronRight size={17}/>
    </button></div>)}
    {!matches && <p>{t(data.counts.item?"noArticleMatch":"empty_item")}</p>}
    <More shown={rows.length} total={matches} disabled={busy||appending} error={failed}
      load={failed?()=>find({query:filter.query}):load}/>
  </section>;
}
