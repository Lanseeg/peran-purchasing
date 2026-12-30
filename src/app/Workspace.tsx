import dynamic from "next/dynamic";
import {LoadingShape} from "./Loading";
import {FamilySpend} from "./FamilySpend";
import {BlankTemplates} from "./BlankTemplates";
import {OrderBook,type OrderContext} from "./OrderBook";
import {useContext} from "react";
import {TechnicalLibrary} from "./TechnicalLibrary";
import {ReviewBoard} from "./ReviewBoard";
import { DeskTools,SpendView } from "./DeskTools";
import { ItemDirectory, type ItemActions } from "./ItemDirectory";
import { Segmentation, type Classify } from "./Segmentation";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import type { Overview } from "../db/workspace";
import { NewSupplier, type Creation } from "./NewSupplier";
import { SupplierDirectory, type DirectoryActions } from "./SupplierDirectory";
import type { Module } from "./registry";

const Procurement=dynamic(()=>import("./Procurement"),{ssr:false});

export function Workspace({ lineContext,orderContext,data, panel, open, creation, actions, classify, articles }: {
  lineContext:{id?:string;launch:number};
  orderContext:OrderContext;
  articles:ItemActions;
  classify?:Classify;
  actions: DirectoryActions;
  creation?: Creation; data: Overview; panel: Module; open: (key: Module) => void;
}) {
  const { t } = useTranslation();
  const tools=useContext(DeskTools);
  if(panel==="lineAnalysis"){
    const node=data.families.find(n=>n.id===lineContext.id);
    return <section className="workspace spend-view line-analysis">
      <h3>{node?.name??t("portfolio")}</h3>
      {lineContext.id&&!node?<p>{t("empty")}</p>:
        <FamilySpend key={lineContext.launch+tools.currency} node={node} nodes={data.families} expanded/>}
    </section>;
  }
  if(panel==="procurement")return <Procurement key={JSON.stringify([data.id,tools.plant,tools.period])}/>;
  if(panel==="orders")return <OrderBook key={JSON.stringify(orderContext)} context={{...orderContext,plant:tools.plant,year:tools.period}}
    organization={data.id} expectedUser={actions.expectedUser} warn={tools.warn} initial={false}/>;
  if (panel === "technical") return <TechnicalLibrary key={data.id} writable={!!actions.edit}/>;
  if (panel === "reviews") return <ReviewBoard key={data.id} writable={!!actions.edit}/>;
  if (panel === "spend") return <section className="workspace">
    <LoadingShape.Provider value="chart"><SpendView nodes={data.families} key={data.id+String(!data.counts.lines)}>
    <h3>{t("poOwn")} · {t("catalogLabel")}</h3>
    <div className="directory-links">
      {(["supplier","item","families"] as const).map(key =>
        <button key={key} onClick={() => open(key)}>
          {t(key === "supplier" ? "activeCount" : key==="families"?"categories23":key)}<b>{key==="families"?data.families.filter(n=>n.level==="category"&&!n.archived).length:data.counts[key]}</b><ArrowUpRight size={17} />
        </button>)}
    </div>
    </SpendView></LoadingShape.Provider>
  </section>;

  return <section className="workspace">
    {panel === "supplier" && creation && <NewSupplier key={"new-"+data.id} {...creation}/>}
    {panel === "families" ? <Segmentation key={data.id} nodes={data.families} total={data.counts.item} activeLines={data.counts.lines}
      busy={actions.busy} save={classify} refresh={()=>actions.search(data.supplier.filter)}/> :
    panel === "supplier" ? <SupplierDirectory key={data.id} data={data.supplier} actions={actions}/> :
    <ItemDirectory key={data.id} data={data} busy={actions.busy} actions={articles}/>}
    {panel==="supplier" && creation && data.supplier.firstImport && <BlankTemplates supplier/>}
  </section>;
}
