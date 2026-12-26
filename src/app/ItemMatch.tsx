import {Loading} from "./Loading";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MatchPreview } from "../db/item-match";

type Props = {line:string;demo:boolean;organization:string;expectedUser:string;refresh:()=>Promise<void>};

export function ItemMatch({line,demo,organization,expectedUser,refresh}:Props) {
  const {t} = useTranslation();
  const [preview,show] = useState<MatchPreview>();
  const [lookup,type] = useState("");
  const [code,choose] = useState("");
  const [remember,memorize] = useState(false);
  const [busy,lock] = useState(false);
  const [failed,fail] = useState(false);
  async function request(save=false,manual=false) {
    if (busy) return;
    lock(true);fail(false);
    try {
      const response = await fetch("/api/account",{method:"POST",
        headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),
        body:JSON.stringify({action:"matchItem",line,demo,organization,expectedUser,
          ...(save ? {code,remember,preview} : manual ? {lookup} : {})})});
      if (!response.ok) throw Error();
      const result = await response.json();
      if (save && result.saved) await refresh();
      else if (result.preview) {
        show(result.preview);choose("");memorize(false);
      } else throw Error();
    } catch { fail(true);show(undefined); }
    finally { lock(false); }
  }
  return <section className="item-match" aria-busy={busy}>
    <button disabled={busy} onClick={()=>request()}>{t("imFind")}</button>
    {busy && <Loading compact/>}
    {failed && <small role="alert">{t("imFailed")}</small>}
    {preview && <>
      <strong>{preview.text || "—"}</strong>
      <small>{t(preview.candidates.length>1 ? "imMany" : preview.candidates.length ? "imOne" : "imNone")}</small>
      {preview.candidates.slice(0,20).map(c=>{
        const title = c.code+" · "+c.name+(c.remembered?" · "+t("imKnown"):"");
        return preview.writable ?
          <button key={c.code} disabled={busy} aria-pressed={code===c.code}
            onClick={()=>choose(c.code)}>{title}</button> : <strong key={c.code}>{title}</strong>;
      })}
      {preview.candidates.length>20 && <small>{t("imLimit")}</small>}
      {preview.linked && <small>{t("imLinked")} · {preview.linked}</small>}
      {preview.writable && <>
        <form onSubmit={e=>{e.preventDefault();void request(false,true);}}>
          <input aria-label={t("imCode")} placeholder={t("imCode")} value={lookup}
            onChange={e=>{type(e.target.value);choose("");}} disabled={busy}/>
          <button disabled={busy || !lookup.trim()}>{t("search")}</button>
        </form>
        {code && <>
          {!!preview.text?.trim() && <label>
            <input type="checkbox" checked={remember} disabled={busy}
              onChange={e=>memorize(e.target.checked)}/> {t("imRemember")}
          </label>}
          <small>{t("imWarning")}</small>
          <button disabled={busy} onClick={()=>request(true)}>{t("imConfirm")} · {code}</button>
        </>}
      </>}
    </>}
  </section>;
}
