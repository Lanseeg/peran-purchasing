import {ClassificationRules} from "./SpendDetails";
import {OrderBook,type OrderContext} from "./OrderBook";
import {useContext} from "react";
import {TechnicalLibrary} from "./TechnicalLibrary";
import {ReviewBoard} from "./ReviewBoard";
import { DeskTools,SpendView } from "./DeskTools";
import { ItemDirectory, type ItemActions } from "./ItemDirectory";
import { Segmentation, type Classify } from "./Segmentation";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Download } from "lucide-react";
import type { Overview } from "../db/workspace";
import { NewSupplier, type Creation } from "./NewSupplier";
import { SupplierDirectory, type DirectoryActions } from "./SupplierDirectory";
import type { Module } from "./registry";

const headers = {
  supplier: ["LIFNR","NAME1","STRAS","PSTLZ","ORT01","LAND1","TELF1","SMTP_ADDR","STCEG","SIREN","SIRET","ZTERM","INCO1","BRSCH"],
  item: ["Code article", "Désignation", "Sous-catégorie"],
  families: ["Famille", "Catégorie", "Sous-catégorie"],
};
const english = {
  supplier: headers.supplier,
  item: ["Item code", "Description", "Subcategory"],
  families: ["Family", "Category", "Subcategory"],
};

export function Workspace({ orderContext,data, panel, open, creation, actions, classify, articles }: {
  orderContext:OrderContext;
  articles:ItemActions;
  classify?:Classify;
  actions: DirectoryActions;
  creation?: Creation; data: Overview; panel: Module; open: (key: Module) => void;
}) {
  const { t,i18n } = useTranslation();
  const tools=useContext(DeskTools);
  if(panel==="orders")return <OrderBook key={JSON.stringify(orderContext)} context={orderContext}
    organization={data.id} expectedUser={actions.expectedUser} warn={tools.warn} initial={false}/>;
  if (panel === "technical") return <TechnicalLibrary key={data.id} writable={!!actions.edit}/>;
  if (panel === "reviews") return <ReviewBoard key={data.id} writable={!!actions.edit}/>;
  if (panel === "spend") return <section className="workspace">
    <SpendView nodes={data.families} key={data.id+String(!data.counts.lines)}>
    <h3>{t("poOwn")} · {t("catalogLabel")}</h3>
    <div className="directory-links">
      {(["supplier","item","families"] as const).map(key =>
        <button key={key} onClick={() => open(key)}>
          {t(key === "supplier" ? "activeCount" : key)}<b>{data.counts[key]}</b><ArrowUpRight size={17} />
        </button>)}
    </div>
    </SpendView>
  </section>;

  const csv = (i18n.language === "fr" ? headers : english)[panel].join(";") + "\r\n";
  return <section className="workspace">
    {panel === "supplier" && creation && <NewSupplier key={"new-"+data.id} {...creation}/>}
    {panel === "families" && <ClassificationRules organization={data.id} expectedUser={actions.expectedUser} nodes={data.families} refresh={()=>tools.refreshWorkspace?.()}/>}
    {panel === "families" ? <Segmentation key={data.id} nodes={data.families} total={data.counts.item} activeLines={data.counts.lines}
      busy={actions.busy} save={classify} refresh={()=>actions.search(data.supplier.filter)}/> :
    panel === "supplier" ? <SupplierDirectory key={data.id} data={data.supplier} actions={actions}/> :
    <ItemDirectory key={data.id} data={data} busy={actions.busy} actions={articles}/>}
    {(panel!=="supplier" || (creation && data.supplier.firstImport)) && <a className="template" download={"peran-"+panel+".csv"}
      href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+csv)}>
      <Download size={18}/>{t(panel==="supplier"?"firstSAP":"blankTemplate")}
    </a>}
  </section>;
}
