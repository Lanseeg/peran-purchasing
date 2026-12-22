import { createContext, useContext, useState } from "react";
import { useTranslation } from "react-i18next";

export type Preferences = {
  currency?:"EUR"|"USD"|"GBP";
  language: "fr" | "en"; theme: "dark" | "light"; animations: boolean; chart: "amount" | "percent";
};
export type Favorite = { archived?:boolean; kind: "supplier" | "item"; code: string; name: string };
export type Personal = { preferences: Preferences | null; favorites: Favorite[] };
export type Change = ({kind:"preferences"} & Preferences) |
  {kind: Favorite["kind"]; code:string; star:boolean};
export const Display = createContext({ light:false, animations:true, chart:"percent" });

export function PersonalPanel({ personal, busy, save }: {
  personal: Personal; busy: boolean; save: (change: Change) => void;
}) {
  const { t, i18n } = useTranslation();
  const { light } = useContext(Display);
  const [kind, setKind] = useState<Favorite["kind"]>("supplier");
  const [code, setCode] = useState("");
  const [draft, setDraft] = useState<Preferences>(() => personal.preferences ?? {
    language: i18n.language === "en" ? "en" : "fr",
    theme: light ? "light" : "dark",
    animations: true, chart: "percent",
  });
  return <div className="personal">
    <fieldset disabled={busy}>
      <legend>{t("personalSettings")}</legend>
      <label>{t("theme")}
        <select value={draft.theme} onChange={e => setDraft({...draft,theme:e.target.value as Preferences["theme"]})}>
          <option value="dark">{t("dark")}</option><option value="light">{t("light")}</option>
        </select>
      </label>
      <label>{t("language")}
        <select value={draft.language} onChange={e => setDraft({...draft,language:e.target.value as Preferences["language"]})}>
          <option value="fr">Français</option><option value="en">English</option>
        </select>
      </label>
      <label>{t("split")}
        <select value={draft.chart} onChange={e => setDraft({...draft,chart:e.target.value as Preferences["chart"]})}>
          <option value="percent">%</option><option value="amount">{draft.currency ?? "EUR"}</option>
        </select>
      </label>
      <label>{t("displayMoney")}
        <select value={draft.currency ?? "EUR"} onChange={e=>setDraft({...draft,currency:e.target.value as Preferences["currency"]})}>
          {["EUR","USD","GBP"].map(c=><option key={c}>{c}</option>)}
        </select>
      </label>
      <label>{t("numberMotion")}<input type="checkbox" checked={draft.animations}
        onChange={e => setDraft({...draft,animations:e.target.checked})} /></label>
      <button className="primary" type="button" onClick={() => save({kind:"preferences",...draft})}>{t("savePersonal")}</button>
    </fieldset>
    <details>
      <summary>{t("favorites")} · {personal.favorites.length}</summary>
      <p>{t("favoriteScope")}</p>
      {personal.favorites.map(f => <button type="button" key={f.kind+":"+f.code}
        disabled={busy} onClick={() => save({kind:f.kind,code:f.code,star:false})}>
        ★ {f.code} · {f.name} — {t("removeFavorite")}
      </button>)}
      <form onSubmit={e => { e.preventDefault(); save({kind,code,star:true}); }}>
        <select aria-label={t("favorites")} disabled={busy} value={kind}
          onChange={e => setKind(e.target.value as Favorite["kind"])}>
          <option value="supplier">{t("supplier")}</option><option value="item">{t("item")}</option>
        </select>
        <input required disabled={busy} value={code} maxLength={200} aria-label={t("refCode")}
          placeholder={t("refCode")} onChange={e => setCode(e.target.value)} />
        <button type="submit" disabled={busy || !code.trim()}>{t("addFavorite")}</button>
      </form>
    </details>
  </div>;
}
