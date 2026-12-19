import { ItemDirectory, type ItemActions } from "./ItemDirectory";
import { Segmentation, type Classify } from "./Segmentation";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Download } from "lucide-react";
import type { Overview } from "../db/workspace";
import { NewSupplier, type Creation } from "./NewSupplier";
import { SupplierDirectory, type DirectoryActions } from "./SupplierDirectory";
import type { Module } from "./registry";

const headers = {
  supplier: ["Code fournisseur", "Nom"],
  item: ["Code article", "Désignation", "Sous-catégorie"],
  families: ["Famille", "Catégorie", "Sous-catégorie"],
};
const english = {
  supplier: ["Supplier code", "Name"],
  item: ["Item code", "Description", "Subcategory"],
  families: ["Family", "Category", "Subcategory"],
};

export function Workspace({ data, panel, open, creation, actions, classify, articles }: {
  articles:ItemActions;
  classify?:Classify;
  actions: DirectoryActions;
  creation?: Creation; data: Overview; panel: Module; open: (key: Module) => void;
}) {
  const { t,i18n } = useTranslation();
  const locale = i18n.language === "fr" ? "fr-FR" : "en-IE";
  if (panel === "spend") return <section className="workspace">
    <small>{t("orderedSpend")}</small>
    {data.totals.length ? data.totals.map(({amount,currency}) =>
      <h1 key={currency}>{new Intl.NumberFormat(locale,{style:"currency",currency}).format(Number(amount))}</h1>
    ) : <h1>{t("noOrders")}</h1>}
    <p>{t("orders")} · {data.counts.orders} &nbsp; {t("orderLines")} · {data.counts.lines}</p>
    <div className="directory-links">
      {(["supplier","item","families"] as const).map(key =>
        <button key={key} onClick={() => open(key)}>
          {t(key === "supplier" ? "activeCount" : key)}<b>{data.counts[key]}</b><ArrowUpRight size={17} />
        </button>)}
    </div>
    <p>{data.counts.lines ? t("currencyScope") : t("startCatalog")}</p>
  </section>;

  const csv = (i18n.language === "fr" ? headers : english)[panel].join(";") + "\r\n";
  return <section className="workspace">
    {panel === "supplier" && creation && <NewSupplier key={data.id} {...creation}/>}
    {panel === "families" ? <Segmentation key={data.id} nodes={data.families} total={data.counts.item}
      busy={actions.busy} save={classify} refresh={()=>actions.search(data.supplier.filter)}/> :
    panel === "supplier" ? <SupplierDirectory key={data.id} data={data.supplier} actions={actions}/> :
    <ItemDirectory key={data.id} data={data} busy={actions.busy} actions={articles}/>}
    <a className="template" download={"peran-"+panel+".csv"}
      href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+csv)}>
      <Download size={18}/>{t("blankTemplate")}
    </a>
  </section>;
}
