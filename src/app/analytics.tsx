import {Kraljic} from "./KraljicMatrix";
import {Pareto} from "./Pareto";
import { Amount } from "./Indicators";
import { Display } from "./Personal";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFavorites } from "./useFavorites";
import { useDemoSource } from "./DemoSource";
import { group, total, type Data } from "./spend";
import { Star, Search, ChevronLeft, ChevronRight } from "lucide-react";
export function useMoney() {
  const { i18n } = useTranslation();
  const formatter = new Intl.NumberFormat(
    i18n.language === "fr" ? "fr-FR" : "en-IE",
    {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  );
  return (n: number) => formatter.format(n / 100);
}
const palette = [
  "#f58036",
  "#40b6b4",
  "#8d91ec",
  "#edbd5b",
  "#cc6998",
  "#92979b",
];
export type View = {
  visit: (kind: "item" | "supplier", name: string) => void;
  target?: string;
  data: Data;
  filtered: Data;
  year: string;
  select: (s: string) => void;
};
export function Spend({ data, filtered, year, select, visit }: View) {
  const { t } = useTranslation(),
    money = useMoney();
  const { chart } = useContext(Display);
  const [mode,setMode] = useState(chart);
  const flip = ()=>setMode(mode==="amount"?"percent":"amount");
  const [selected,pick] = useState<string>();
  const [key, K] = useState<"supplier" | "category">("category");
  const [ranking,rank]=useState<"supplier"|"item"|"category">("item");
  const years = group(data, "year"),
    max = Math.max(1, ...years.map((a) => a[1]));
  const sum = total(filtered),
    parts = group(filtered, key);
  const compact = parts.length>6 && selected===undefined;
  if (compact)
    parts.splice(5, Infinity, [
      t("other"),
      parts.slice(5).reduce((a, b) => a + b[1], 0),
    ]);
  let start = 0;
  const stops = parts
    .map(([, n], i) => {
      const a = start;
      start += (100 * n) / (sum || 1);
      return palette[i%palette.length] + " " + a + "% " + start + "%";
    })
    .join(",");
  return (
    <>
      <div className="headline">
        <div>
          <small>{t("portfolio")}</small>
          <h1><button onClick={flip} title={t("flipShare")}><Amount cents={sum} format={money} /></button></h1>
        </div>
        <select
          aria-label={t("year")}
          value={year}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{t("all")}</option>
          {years.map(([x]) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <Kraljic key={year} demo={filtered} currency="EUR" jump={entry=>visit(entry.kind,entry.code)}/>
      <details className="local-abc">
        <summary>Pareto ABC</summary>
        <select value={ranking} onChange={e=>rank(e.target.value as typeof ranking)}>
          {(["item","supplier","category"] as const).map(k=><option key={k} value={k}>{t(k==="category"?"categoryLevel":k)}</option>)}
        </select>
        <Pareto key={year+ranking} parts={group(filtered,ranking).map(([label,value],index)=>({index,label,value}))}
          format={money} visit={i=>{
            const label=group(filtered,ranking)[i][0];
            if(ranking==="category"){K("category");pick(label);}
            else visit(ranking,label);
          }}/>
      </details>
      <h3>{t("trend")}</h3>
      <div className="bars">
        {years.map(([x, v]) => (
          <button
            key={x}
            aria-pressed={x === year}
            onClick={() => select(year === x ? "" : x)}
          >
            <small>{money(v)}</small>
            <i style={{ height: Math.max(1, (v / max) * 94) }} />
            <span>{x}</span>
          </button>
        ))}
      </div>
      <div className="headline">
        <h3>{t("split")}</h3>
        <select
          aria-label={t("split")}
          value={key}
          onChange={(e) => {pick(undefined);K(e.target.value as typeof key);}}
        >
          <option value="category">{t("category")}</option>
          <option value="supplier">{t("supplier")}</option>
        </select>
      </div>
      <div className="breakdown">
        <div
          className="ring"
          style={{
            background: sum ? "conic-gradient(" + stops + ")" : "var(--border)",
          }}
        >
          <b>
            {filtered.length}
            <small>{t("rows")}</small>
          </b>
        </div>
        <div>
          {parts.map(([x, v], i) => (
            <div className="legend click-legend" key={i}>
              <i style={{ background: palette[i%palette.length] }} />
              <button onClick={()=>compact && i===5 ? pick("") : key==="supplier" ? visit("supplier",x) : pick(selected===x ? undefined : x)}>{x}</button>
              <button title={t("flipShare")} onClick={flip}>{mode === "amount" ? money(v) : (sum ? ((v * 100) / sum).toFixed(1) : 0) + "%"}</button>
            </div>
          ))}
        </div>
      </div>
      {selected && <div className="local-items"><h3>{selected}</h3>
        {group(filtered.filter(row=>row.category===selected),"item").map(([name,value])=>
          <button key={name} className="entry" onClick={()=>visit("item",name)}><span>{name}</span>{money(value)}</button>)}
      </div>}
    </>
  );
}
export function LocalFavorites({data,visit}:Pick<View,"data"|"visit">) {
  const {t}=useTranslation();
  const items=useFavorites(data,"item").favorites;
  const suppliers=useFavorites(data,"supplier").favorites;
  return <div className="desk-list">
    {!items.size && !suppliers.size && <p>{t("noFavorites")}</p>}
    {(["item","supplier"] as const).map(k=>Array.from(k==="item"?items:suppliers,n=>
      <button key={k+n} onClick={()=>visit(k,n)}>★ {t(k)} · {n}</button>))}
  </div>;
}
export function Breakdown({ title, rows, onOpen }: {
  onOpen?: (name: string) => void;
  title: string;
  rows: [string, number][];
}) {
  const money = useMoney();
  const max = rows.reduce((m, [, value]) => Math.max(m, Math.abs(value)), 1);
  return (
    <details className="breakdown">
      <summary>{title} ({rows.length})</summary>
      <ul>
        {rows.map(([name, value]) => (
          <li key={name}>
            {onOpen ? <button className="record-link" onClick={() => onOpen(name)}>{name} ↗</button> : <span>{name}</span>}
            <strong>{money(value)}</strong>
            <i aria-hidden="true" style={{
              width: Math.abs(value) / max * 100 + "%",
              background: value < 0 ? "currentColor" : "var(--orange)",
            }} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function Directory({
  target, visit,
  data,
  filtered,
  by,
}: {
  data: Data;
  filtered: Data;
  by: "item" | "supplier";
  visit: View["visit"];
  target?: string;
}) {
  const { t } = useTranslation(),
    money = useMoney();
  const portfolio = group(filtered, by);
  const [query, Q] = useState(""),
    [page, P] = useState(() => Math.floor(Math.max(0, portfolio.findIndex(([x]) => x === target)) / 6)),
    [choice, C] = useState(target ?? "");
  const base = useDemoSource();
  const { favorites, toggle } = useFavorites(data, by);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  // Search narrows the directory, never the portfolio used for ranking.
  const starred = portfolio.filter(([name]) => favorites.has(name));
  const rows = (onlyFavorites ? starred : portfolio).filter(([x]) =>
    x.toLowerCase().includes(query.toLowerCase()),
  );
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / 6) - 1));
  const visible = rows.slice(currentPage * 6, currentPage * 6 + 6);
  const selected = visible.find(([x]) => x === choice) ?? visible[0];
  const saved = selected && favorites.has(selected[0]);
  const action = t(saved ? "removeFavorite" : "addFavorite");
  const rank = portfolio.findIndex(([, amount]) => amount === selected?.[1]) + 1;
  const subset = filtered.filter((r) => r[by] === selected?.[0]);
  const other = by === "item" ? "supplier" : "item";
  const partners = group(subset, other);
  return (
    <>
      <label className="search">
        <Search size={17} />
        <input
          aria-label={t("search")}
          placeholder={t("search")}
          value={query}
          onChange={(e) => {
            Q(e.target.value);
            P(0);
            C("");
          }}
        />
      </label>
      <div className="favorites-tools">
        <button
          aria-pressed={onlyFavorites}
          onClick={() => {
            setOnlyFavorites(!onlyFavorites);
            P(0);
          }}
        >
          <Star size={16} aria-hidden="true" />
          {t("favorites")} ({starred.length})
        </button>
        {data !== base && <small>{t("temporaryFavorites")}</small>}
      </div>
      {selected ? (
        <>
          <div className="summary">
            <div className="favorite-title">
              <h3 tabIndex={-1}>{selected[0]}</h3>
              <button
                title={action}
                aria-label={action + " · " + selected[0]}
                onClick={() => toggle(selected[0])}
              >
                <Star size={21} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            </div>
            <b><Amount cents={selected[1]} format={money} /></b>
            <small>
              {t("share")} ·{" "}
              {((100 * selected[1]) / (total(filtered) || 1)).toFixed(1)}%
              &nbsp; / &nbsp; {partners.length} {t(other)}
            </small>
            <small>{t("spendRank")} · {rank} / {portfolio.length}</small>
            <Breakdown title={t("byCategory")} rows={group(subset, "category")} />
            <Breakdown title={t(by === "item" ? "bySupplier" : "byItem")} rows={partners} onOpen={name => visit(other, name)} />
            <Breakdown title={t("byYear")} rows={group(subset, "year")} />
          </div>
          {visible.map(([x, v]) => (
            <div className="star-row" key={x}>
            <button className="quick-star" aria-pressed={favorites.has(x)} onClick={()=>toggle(x)}
              aria-label={t(favorites.has(x)?"removeFavorite":"addFavorite")+" · "+x}>
              <Star size={18} fill={favorites.has(x)?"currentColor":"none"}/></button>
            <button
              className="entry"
              aria-pressed={x === selected[0]}
              onClick={() => C(x)}
            >
              <span>
                {x}
              </span>
              <b>{money(v)}</b>
            </button></div>
          ))}
          {rows.length > 6 && (
            <div className="headline">
              <button
                disabled={!currentPage}
                aria-label={t("prev")}
                onClick={() => P(currentPage - 1)}
              >
                <ChevronLeft />
              </button>
              {currentPage + 1} / {Math.ceil(rows.length / 6)}
              <button
                disabled={(currentPage + 1) * 6 >= rows.length}
                aria-label={t("next")}
                onClick={() => P(currentPage + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      ) : (
        <p>{t(onlyFavorites ? "noFavorites" : "empty")}</p>
      )}
    </>
  );
}
export const Suppliers = ({ data, filtered, target, visit }: View) => (
  <Directory target={target} visit={visit} data={data} filtered={filtered} by="supplier" />
);
export const Items = ({ data, filtered, target, visit }: View) => (
  <Directory target={target} visit={visit} data={data} filtered={filtered} by="item" />
);
