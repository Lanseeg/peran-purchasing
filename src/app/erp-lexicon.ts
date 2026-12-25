// The labels in an export can vary by version, language and company configuration.
export const systems=["SAP · ME80FN","Sage X3","Dynamics 365","Oracle Fusion"] as const;
export const references=[
  [
    ["NB · FO","https://help.sap.com/docs/strategic-sourcing/rfq-and-award-integration-with-sap-ariba-sourcing/sap-erp-integration-with-sap-ariba-sourcing-data-flow"],
    ["FO","https://help.sap.com/docs/SAP_ERP/b704a8db767040a08100adc846218964/6b1dbf53d25ab64ce10000000a174cb4.html"],
    ["BSART · UB","https://help.sap.com/doc/e9be5c2da70a4e4a84f166a70973083e/5.0/en-US/SAP_Replenishment_Planning_Administration_Guide.pdf#page=14"],
    ["K · F · P","https://help.sap.com/docs/SAP_S4HANA_CLOUD/ee9ee0ca4c3942068ea584d2f929b5b1/551fde6226af4a1ebe851ce30736bc9a.html"]
  ],
  [["Sage X3","https://online-help.sagex3.com/erp/12/fr-fr/Content/FCT/GESPOH.htm"]],
  [["Microsoft Learn","https://learn.microsoft.com/en-us/dynamics365/supply-chain/procurement/purchase-order-overview"]],
  [["Oracle Procurement","https://docs.oracle.com/en/cloud/saas/procurement/26b/oaprc/using-procurement.pdf#page=347"]]
];

// Export key, corresponding PERAN label, French and English guidance.
export const lexicon:[string,string,string,string][][]=[
  [
    ["NB · BSART","docType","Commande standard. Vous achetez des articles ou des services auprès d’un fournisseur. Comparez les montants nets des postes.","Standard purchase order for goods or services. Compare the net line amounts."],
    ["FO · BSART","docType","Commande-cadre. Pour une prestation récurrente, vérifiez la période de validité et le plafond éventuel. Le montant commandé peut différer des factures reçues.","Framework order. For recurring services, check the validity dates and any spending limit. Ordered and invoiced values may differ."],
    ["UB · BSART","docType","Commande de transfert de stock entre sites. Isolez ces transferts si vous étudiez uniquement les achats externes.","Stock transport order between plants. Separate transfers when reviewing external spend."],
    ["ZIN · Z… · BSART","docType","Code personnalisé. Demandez à votre équipe SAP le libellé de ZIN pour la société et la source concernées. Le code seul ne précise pas la nature de l’achat.","Custom code. Ask your SAP team for the ZIN definition for this company and source. Its meaning cannot be inferred from the code alone."],
    ["KOSTL","costCenter","Unité qui supporte la charge, par exemple un atelier ou le service maintenance. Le code et son libellé dépendent de votre comptabilité analytique. Un champ vide peut correspondre à une autre imputation.","Unit charged for the purchase, such as a workshop or maintenance department. Your accounting team defines the codes. A blank may indicate another assignment."],
    ["K · F · P · KNTTP","account","K affecte la charge à un centre de coûts, F à un ordre, P à un projet. Pour identifier le service qui consomme le budget, commencez par K puis consultez le centre de coûts.","K charges a cost centre, F an order and P a project. To identify the department using the budget, start with K and check the cost centre."],
    ["EKGRP","buyerGroup","Acheteur ou équipe responsable de l’achat. Plusieurs équipes peuvent acheter pour le même centre de coûts.","Buyer or team responsible for procurement. Several teams can buy for the same cost centre."],
    ["EKORG","purchOrg","Unité qui organise les achats. Comparez les prix négociés pour plusieurs sites d’une même organisation.","Unit responsible for purchasing. Compare negotiated prices across its plants."],
    ["BUKRS","company","Société comptable qui porte l’opération. Vérifiez ce périmètre avant de comparer deux entités.","Company code used for accounting. Check the scope before comparing legal entities."],
    ["WERKS","site","Division ou site du poste. Une même commande peut regrouper plusieurs sites.","Plant on the order line. One purchase order can cover several plants."],
    ["MATKL","materialGroup","Groupe de marchandises. Utilisez-le pour regrouper les achats de même nature, y compris les prestations sans code article.","Material group. Use it to group similar purchases, including services without an item code."],
    ["EBELN · EBELP","order","EBELN identifie la commande et EBELP le poste. Une commande de trois postes compte une seule fois dans le nombre de commandes.","EBELN identifies the purchase order and EBELP its line. Three lines on one order count as one order."],
    ["RETPO · X","returned","Dans PERAN, un retour marqué X réduit les dépenses une seule fois. Un poste supprimé est exclu du total.","PERAN deducts a return marked X once. Deleted lines are excluded from totals."]
  ],
  [
    ["POHNUM · ORDDAT","order","Numéro et date de commande. Pour étudier l’évolution des achats, choisissez la date de commande plutôt que la date prévue de réception.","Order number and date. Use the order date rather than the expected receipt date for a purchase trend."],
    ["POHFCY · PRHFCY","site","POHFCY désigne le site qui commande et PRHFCY celui qui reçoit. Choisissez le second pour comparer les livraisons par établissement.","POHFCY is the ordering site and PRHFCY the receiving site. Choose the latter to compare deliveries by location."],
    ["CCE","costCenter","Section analytique. Vérifiez quel axe représente vos centres de coûts. Une section peut aussi correspondre à un projet ou à une activité.","Analytical dimension value. Check which dimension represents your cost centres. Other dimensions can identify projects or activities."],
    ["BPSNUM","vendor","Identifiant du fournisseur. Conservez les zéros en début de code pour rapprocher les exports.","Supplier identifier. Preserve leading zeros when matching exports."],
    ["ITMREF","item","Référence article. Utilisez ce code stable pour retrouver les commandes malgré un changement de désignation.","Item reference. Use the stable code to find orders after a description change."],
    ["NETPRI","price","Prix net unitaire. Pour analyser la dépense, sélectionnez le montant net de la ligne dans la devise de commande.","Net unit price. For spend analysis select the net line total in the order currency."]
  ],
  [
    ["Purchase order","docType","Commande fournisseur suivie de la réception puis de la facturation. Comparez les lignes par fournisseur et devise.","Vendor order followed through receipt and invoicing. Compare lines by supplier and currency."],
    ["Journal","docType","Brouillon de commande. Écartez-le de votre export si vous voulez uniquement les engagements confirmés.","Draft order. Exclude it from your export when reporting confirmed commitments."],
    ["Returned order · RMA","returned","Retour au fournisseur. Vérifiez le numéro d’autorisation de retour et le signe des quantités. PERAN attend une quantité positive et un indicateur de retour X.","Vendor return. Check the return authorisation and quantity sign. PERAN expects positive quantities and an X return flag."]
  ],
  [
    ["Procurement BU","purchOrg","Unité opérationnelle qui gère l’achat. Elle peut acheter pour plusieurs unités demandeuses.","Business unit managing the purchase. It may buy for several requisitioning units."],
    ["Requisitioning BU","department","Unité à l’origine du besoin. Vérifiez la correspondance avec vos services avant de les regrouper.","Business unit requesting the goods or services. Check how it maps to your departments."],
    ["Schedule · Distribution","amount","Une échéance de livraison peut comporter plusieurs ventilations comptables. Si le montant du poste est répété, ne l’additionnez qu’une fois.","One delivery schedule can have multiple accounting distributions. Count a repeated line total only once."]
  ]
];

export function normalizeTerm(text:string){
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}
