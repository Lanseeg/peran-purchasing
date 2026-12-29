import {useTranslation} from "react-i18next";

export function ImportHelp(){
  const {t}=useTranslation();
  return <details className="erp-help"><summary>{t("erpGuides")}</summary>
    <details><summary>{t("readSource")}</summary><p>{t("formatGuide")}</p></details>
    <details><summary>{t("mapTab_deliveries")} · OTD</summary><p>{t("delivery18")}</p><p>{t("flagGuide")}</p></details>
    <details><summary>{t("field_projectNo")} · SAP</summary><p>{t("help_projectNo")}</p></details>
    <details><summary>{t("sapMaster")}</summary><p>{t("masterGuide")}</p></details>
    {["SAP · ME80FN","Sage X3","Microsoft Dynamics 365","Oracle Fusion"].map((name,i)=>
      <details key={name}><summary>{name}</summary><p>{t("guide"+i)}</p></details>)}
    <details><summary>{t("guideAI")}</summary>
      <strong>{t("aiWarning")}</strong>
      <textarea aria-label={t("guideAI")} readOnly value={t("aiPrompt")} onFocus={e=>e.target.select()}/>
    </details>
  </details>;
}
