import { Save } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { useTranslation } from "react-i18next";

export type Preferences = {
  currency?:"EUR"|"USD"|"GBP"|"CNY"|"JPY"|"CHF";
  language: "fr" | "en"; theme: "dark" | "light"; animations: boolean; chart: "amount" | "percent";
};
export type Favorite = { archived?:boolean; kind: "supplier" | "item"; code: string; name: string };
export type Personal = { preferences: Preferences | null; favorites: Favorite[] };
export type Change = ({kind:"preferences"} & Preferences) |
  {kind:"items";codes:string[]} | {kind: Favorite["kind"]; code:string; star:boolean};
export const Display = createContext({ light:false, animations:true, chart:"percent" });

export function PersonalPanel({ personal, busy, save, money=false }: {
  money?:boolean;
  personal: Personal; busy: boolean; save: (change: Change) => void;
}) {
  const { t, i18n } = useTranslation();
  const { light } = useContext(Display);
  const [draft, setDraft] = useState<Preferences>(() => personal.preferences ?? {
    language: i18n.language === "en" ? "en" : "fr",
    theme: light ? "light" : "dark",
    animations: true, chart: "percent",
  });
  return <div className="personal">
    <fieldset className={money?"money-choice":undefined} disabled={busy}>
      <legend>{t(money?"moneyTab":"personalSettings")}</legend>
      {!money&&<>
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
      </>}
      {money?<label>{t("displayMoney")}
        <select name="display-currency" value={draft.currency ?? "EUR"} onChange={e=>setDraft({...draft,currency:e.target.value as Preferences["currency"]})}>
          {["EUR","USD","GBP","CNY","JPY","CHF"].map(c=><option key={c}>{c}</option>)}
        </select>
      </label>:
      <label>{t("numberMotion")}<input type="checkbox" checked={draft.animations}
        onChange={e => setDraft({...draft,animations:e.target.checked})} /></label>}
      <button className="primary" type="button" title={t("savePersonal")} aria-label={t("savePersonal")}
        onClick={() => save({kind:"preferences",...draft})}>{money?<Save size={18} aria-hidden/>:t("savePersonal")}</button>
    </fieldset>
  </div>;
}

export function AddFavorite({busy,save}:{busy:boolean;save:(change:Change)=>void}){
  const {t}=useTranslation();
  const [kind, setKind] = useState<Favorite["kind"]>("supplier");
  const [code, setCode] = useState("");
  return <details className="personal add-by-code">
      <summary>{t("addByCode")}</summary>
      <form onSubmit={e => { e.preventDefault(); save({kind,code,star:true}); }}>
        <select aria-label={t("favorites")} disabled={busy} value={kind}
          onChange={e => setKind(e.target.value as Favorite["kind"])}>
          <option value="supplier">{t("supplier")}</option><option value="item">{t("item")}</option>
        </select>
        <input required disabled={busy} value={code} maxLength={200} aria-label={t("refCode")}
          placeholder={t("refCode")} onChange={e => setCode(e.target.value)} />
        <button type="submit" disabled={busy || !code.trim()}>{t("addFavorite")}</button>
      </form>
    </details>;
}
