import { Amount, Shares } from "./Indicators";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, FolderTree } from "lucide-react";
import { useDemoSource } from "./DemoSource";
import { demo, group, total, type Data } from "./spend";
import { Breakdown, useMoney, type View } from "./analytics";
import { explore, type Path, type Rules } from "./classification";

const initial: Rules = new Map([
  ["Hardware", ["Production", "Components", "Hardware"]],
  ["Electronics", ["Production", "Components", "Electronics"]],
  ["Machining", ["Production", "Subcontracting", "Machining"]],
  ["Logistics", ["Indirect", "Transport", "Logistics"]],
  ["Services", ["Indirect", "Operations", "Services"]],
]);

type Books = Map<Data, Rules>;
const Catalog = createContext<{
  books: Books;
  save: (data: Data, rules: Rules) => void;
} | null>(null);

// Mounted inside the active desktop. Leaving the demo clears all imported labels.
export function CatalogProvider({ children }: { children: ReactNode }) {
  const base = useDemoSource();
  const [books, setBooks] = useState<Books>(() => new Map([[base, base === demo ? initial : new Map<string, Path>(base.map(row => [row.category, row.path!]))]]));
  function save(data: Data, rules: Rules) {
    setBooks(previous => new Map(previous).set(data, rules));
  }
  return <Catalog.Provider value={{ books, save }}>{children}</Catalog.Provider>;
}

const levels = ["familyLevel", "categoryLevel", "subLevel"] as const;

export function Families({ data, filtered, year, visit }: View) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const base = useDemoSource();
  const { books, save } = useContext(Catalog)!;
  const rules = books.get(data) ?? new Map<string, Path>();
  const [path, setPath] = useState<(string | null)[]>([]);
  const [source, setSource] = useState("");
  const [notice, setNotice] = useState("");
  const { rows, branches } = explore(filtered, rules, path);
  const suppliers = group(rows, "supplier");
  const items = group(rows, "item");
  const sources = group(data, "category");
  const active = source || sources.find(([name]) => !rules.has(name))?.[0] || sources[0][0];
  const existing = rules.get(active);

  // Only suggest an exact match when earlier imports agree. Always require confirmation.
  const matches = new Map<string, Path>();
  for (const [other, book] of books) {
    const match = book.get(active);
    if (other !== base && other !== data && match) matches.set(JSON.stringify(match), match);
  }
  const suggestion = !existing && data !== base && matches.size === 1
    ? [...matches.values()][0] : undefined;

  function update(route?: Path) {
    const next = new Map(rules);
    if (route) next.set(active, route);
    else next.delete(active);
    save(data, next);
    setSource(active);
    setPath([]);
    setNotice(route ? "classified" : "unclassified");
  }

  return (
    <div className="catalog">
      <div className="trail">
        <button onClick={() => setPath([])}><FolderTree size={16} />{t("portfolio")}</button>
        {path.map((name, i) => (
          <button key={i} onClick={() => setPath(path.slice(0, i + 1))}>
            <ChevronRight size={14} />{name ?? t("unclassified")}
          </button>
        ))}
      </div>
      <section className="summary">
        <small>{year || t("all")} · {rows.length} {t("rows")}</small>
        <b><Amount cents={total(rows)} format={money} /></b>
        <small>{t("supplier")} · {suppliers.length} &nbsp; {t("item")} · {items.length}</small>
        <Breakdown title={t("bySupplier")} rows={suppliers} onOpen={name => visit("supplier", name)} />
        <Breakdown title={t("byItem")} rows={items} onOpen={name => visit("item", name)} />
      </section>
      <Shares rows={branches.length ? branches : suppliers}
        title={branches.length ? t("split") : t("bySupplier")}
        locale={i18n.language} other={t("other")} missing={t("unclassified")}
        visit={name => branches.length ? setPath([...path, name]) : visit("supplier", name!)} />
      {branches.length > 0 && <h3>{t(levels[path.length])}</h3>}
      {branches.map(([name, amount]) => (
        <button className="entry" key={JSON.stringify(name)} onClick={() => setPath([...path, name])}>
          <span>{name ?? t("unclassified")}</span>
          <strong>{money(amount)} ›</strong>
        </button>
      ))}
      {!branches.length && <Breakdown title={t("sourceLabel")} rows={group(rows, "category")} />}
      <details className="rule-editor">
        <summary>{t("editRules")} · {rules.size}/{sources.length}</summary>
        <p>{t("ruleScope")}</p>
        <label>{t("sourceLabel")}
          <select value={active} onChange={e => { setSource(e.target.value); setNotice(""); }}>
            {sources.map(([name]) => (
              <option key={name} value={name}>{rules.has(name) ? "✓ " : ""}{name}</option>
            ))}
          </select>
        </label>
        {suggestion && <p>{t("suggested")}</p>}
        {!existing && data !== base && matches.size > 1 && <p>{t("ambiguous")}</p>}
        <form key={JSON.stringify([active, existing, suggestion])} onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const route = levels.map(key => String(fields.get(key)).trim()) as Path;
          if (route.every(Boolean)) update(route);
        }}>
          {levels.map((level, i) => (
            <label key={level}>{t(level)}
              <input name={level} required pattern={String.raw`.*\S.*`} maxLength={100}
                defaultValue={(existing ?? suggestion)?.[i] ?? ""} />
            </label>
          ))}
          <p>{t("impact")} · {data.filter(row => row.category === active).length} {t("rows")}</p>
          <button className="primary" type="submit">{t("assign")}</button>
          {existing && <button type="button" onClick={() => update()}>{t("clearRule")}</button>}
        </form>
        <div role="status">{notice && t(notice)}</div>
      </details>
    </div>
  );
}
