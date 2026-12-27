import {Download} from "lucide-react";
import {useTranslation} from "react-i18next";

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

export function BlankTemplates({supplier=false}:{supplier?:boolean}) {
  const {t,i18n}=useTranslation();
  const columns=i18n.language==="fr"?headers:english;
  const panels=supplier?["supplier"] as const:["item","families"] as const;
  return <div className="workspace">{panels.map(panel=>
    <a key={panel} className="template" download={"peran-"+panel+".csv"}
      href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+columns[panel].join(";")+"\r\n")}>
      <Download size={18}/>{panel==="supplier"?t("firstSAP"):t(panel)+" · "+t("blankTemplate")}
    </a>)}</div>;
}
