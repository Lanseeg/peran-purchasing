import {DeskTools} from "./DeskTools";
import {ArrowUpRight} from "lucide-react";
import { useContext,useState } from "react";
import { useTranslation } from "react-i18next";
import type { Sources } from "../db/sourcing";

type Link = Sources["links"][number];
type Terms = Link["history"][number];
type Props = {side:"supplier"|"item";code:string;organization:string;expectedUser:string;
  writable?:boolean;busy:boolean;refresh?:()=>void};
const clean = (n:string|null)=>n?.includes(".") ? n.replace(/0+$/,"").replace(/\.$/,"") : n || "—";

export function Sourcing({side,code,organization,expectedUser,writable,busy,refresh}:Props) {
  const {jump}=useContext(DeskTools);
  const {t,i18n} = useTranslation();
  const [book,setBook] = useState<Sources>();
  const [draft,setDraft] = useState<Link|"site"|"new">();
  const [issue,fail] = useState("");
  const [saved,notify] = useState(false);
  const [loading,lock] = useState(false);
  const [query,type] = useState("");
  const disabled = busy || loading;
  const link = typeof draft==="object" ? draft : undefined;
  const previous = link?.history[0];
  const title = side==="item" ? "sourcesTitle" : "sourcesReverse";
  const locale = i18n.language==="fr" ? "fr-FR" : "en-GB";

  function edit(next?:typeof draft) {
    setDraft(next); fail(""); notify(false);
  }
  async function load(change?:Record<string,unknown>,search=false) {
    if (disabled) return;
    lock(true); fail(""); notify(false);
    try {
      const response = await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"sourcing",organization,expectedUser,side,code,change,query:query.trim()})});
      const result = await response.json();
      if (!response.ok || !result.details) {
        if (response.status===401 || response.status===403) { setBook(undefined); setDraft(undefined); }
        fail(result.issue || "orgUnavailable"); return;
      }
      setBook(result.details);
      if (!search) setDraft(undefined);
      if (change) { notify(true); refresh?.(); }
    } catch { fail("orgUnavailable"); }
    finally { lock(false); }
  }
  function submit(form:HTMLFormElement) {
    const fields = Object.fromEntries(new FormData(form));
    void load(draft==="site" ? {...fields,action:"site"} : {
      ...fields,action:"terms",preferred:fields.preferred==="on",
      supplier:link?.code ?? fields.supplier,site:link?.site ?? fields.site,
      existing:!!link,version:previous?.version ?? 0,
    });
  }
  function summary(h:Terms) {
    return <div className="rate">
      <strong>{clean(h.price)} {h.currency} / {h.unit}</strong>
      <span>{t("qual_"+h.qualification)}{h.preferred && " · "+t("ratePreferred")}</span>
      <small>V{h.version} · {new Date(h.recorded).toLocaleString(locale)}
        {h.until && " · "+t("rateUntil")+" "+h.until}</small>
      <small>MOQ {clean(h.moq)} · {t("rateMultiple")} {clean(h.multiple)}
        {" · "}{t("rateDays")} {h.days ?? "—"} · {h.incoterm ?? "—"}</small>
    </div>;
  }
  return <section className="sourcing" aria-busy={loading}>
    <button className="source-open" disabled={disabled || !!draft} onClick={()=>load()}>
      {t(title)}{book && " · "+book.links.length}
    </button>
    {issue && <strong role="alert">{t(issue)}</strong>}
    {saved && <small role="status">{t("entrySaved")}</small>}
    {book && <>
      {writable && !draft && <>
        {!book.sites.length && <small>{t("sourceNeedsSite")}</small>}
        {book.admin && <button className="make-site" disabled={disabled} onClick={()=>edit("site")}>{t("makeSite")}</button>}
        {!!book.sites.length && <button className="primary make-link" disabled={disabled}
          onClick={()=>edit("new")}>{t("makeSource")}</button>}
      </>}
      {writable && draft && <>
        {draft==="new" && <form className="source-search" onSubmit={e=>{e.preventDefault();void load(undefined,true);}}>
          <label>{t("searchSup")}<input value={query} disabled={disabled} maxLength={200} onChange={e=>type(e.target.value)}/></label>
          <button disabled={disabled}>{t("search")}</button>
          <small>{t("sourceLimit")}</small>
        </form>}
        <form className="source-form" onSubmit={e=>{e.preventDefault();submit(e.currentTarget);}}>
          <fieldset disabled={disabled}>
            {draft==="site" ? <>
              <strong>{t("makeSite")}</strong>
              <label>{t("siteRef")}<input required name="site" maxLength={40}/></label>
              <label>{t("siteLabel")}<input required name="name" maxLength={160}/></label>
            </> : <>
              {link ? <strong>{link.code} · {link.name} / {link.siteName}</strong> : <>
                <label>{t("mySite")}<select name="site" required defaultValue="">
                  <option value="">—</option>
                  {book.sites.map(s=><option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
                </select></label>
                <label>{t("supplier")}<select key={book.choices.map(c=>c.code).join("|")} name="supplier" required defaultValue="">
                  <option value="">—</option>
                  {book.choices.map(s=><option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
                </select></label>
                <label>{t("externalRef")}<input name="reference" maxLength={100}/></label>
              </>}
              <label>{t("ratePrice")}<input name="price" inputMode="decimal" required defaultValue={previous && clean(previous.price)}/></label>
              <label>{t("rateCurrency")}<select name="currency" defaultValue={previous?.currency ?? "EUR"}>
                {["EUR","USD","GBP"].map(v=><option key={v}>{v}</option>)}
              </select></label>
              <label>{t("rateUnit")}<input name="unit" maxLength={16} required placeholder="KG" defaultValue={previous?.unit}/></label>
              <label>{t("rateMoq")}<input name="moq" inputMode="decimal" defaultValue={previous?.moq ?? ""}/></label>
              <label>{t("rateMultiple")}<input name="multiple" inputMode="decimal" defaultValue={previous?.multiple ?? ""}/></label>
              <label>{t("rateDays")}<input name="days" type="number" min="0" max="36500" defaultValue={previous?.days ?? ""}/></label>
              <label>Incoterm<select name="incoterm" defaultValue={previous?.incoterm ?? ""}>
                <option value="">—</option>
                {"EXW FCA CPT CIP DAP DPU DDP FAS FOB CFR CIF".split(" ").map(v=><option key={v}>{v}</option>)}
              </select></label>
              <label>Qualification<select name="qualification" defaultValue={previous?.qualification ?? "pending"}>
                {["pending","approved","blocked"].map(v=><option key={v} value={v}>{t("qual_"+v)}</option>)}
              </select></label>
              <label className="rate-check"><input name="preferred" type="checkbox" defaultChecked={previous?.preferred}/>
                {t("ratePreferred")} · {t("approvedOnly")}</label>
              <label>{t("rateUntil")}<input type="date" name="until" defaultValue={previous?.until ?? ""}/></label>
              <small>{t("rateStart")}</small>
            </>}
            <button type="submit" className="primary">{t("saveEntry")}</button>
            <button type="button" onClick={()=>edit()}>{t("cancel")}</button>
          </fieldset>
        </form>
      </>}
      {!book.links.length && !draft && <small>{t("noSource")}</small>}
      {!draft && book.links.map(row=>{
        const [latest,...older] = row.history;
        return <div className="source-card" key={JSON.stringify([row.site,row.code])}>
          <b>{row.code} · {row.name} {side==="supplier"&&<button disabled={disabled} title={t("itemOpen18")} aria-label={t("itemOpen18")+" "+row.code} onClick={()=>jump({kind:"item",code:row.code},row.archived)}><ArrowUpRight size={16}/></button>}</b>
          <small>{row.site} · {row.siteName}{row.reference && " · "+row.reference}</small>
          {row.archived && <strong>{t("sourceArchived")}</strong>}
          {latest ? <>{summary(latest)}{latest.expired && <strong>{t("rateExpired")}</strong>}</> :
            <small>{t("noRate")}</small>}
          {!!older.length && <details><summary>{t("rateHistory")} · {older.length}</summary>
            {older.map(h=><div key={h.version}>{summary(h)}</div>)}</details>}
          {writable && !row.archived && <button disabled={disabled} onClick={()=>edit(row)}>{t("newRate")}</button>}
        </div>;
      })}
    </>}
  </section>;
}
