export const fields = {
  docType:["purchasingdoctype", "bsart", "typedocumentachat", "typededocumentdachat", "typedecommande", "purchasingdocumenttype", "bestellart", "clasededocumentodecompras"],
  docCategory:["purchdoccategory", "bstyp", "categoriedudocument", "categoriedocumentachat", "purchasingdocumentcategory", "belegtyp"],
  purchOrg:["purchasingorganization", "ekorg", "organisationachats", "organisationdachats", "purchasingorganisation", "einkaufsorganisation", "organizaciondecompras"],
  planner:["approvisionneur","codeapprovisionneur","nomapprovisionneur","appro","codeappro","supplyplanner","materialplanner","mrpcontroller","dispo","gestionnairemrp","replenishmentplanner"],
  buyerGroup:["acheteur","codeacheteur","buyer","buyercode","purchasinggroup", "ekgrp", "groupeacheteurs", "groupedacheteurs", "groupeacheteur", "einkaufsgruppe","einkaufergruppe", "grupodecompras"],
  company:["companycode", "bukrs", "societe", "codesociete", "buchungskreis", "sociedad"],
  storage:["storagelocation", "lgort", "magasin", "lagerort", "almacen", "emplacementdestockage"],
  materialGroup:["materialgroup", "matkl", "groupedemarchandises", "groupemarchandises", "groupemarchandise", "groupearticles", "warengruppe", "grupodearticulos"],
  groupName:["materialgroupdesc", "wgbez", "materialgroupdescription", "designationgroupemarchandises", "libellegroupemarchandises", "warengruppenbezeichnung"],
  itemCategory:["itemcategory", "pstyp", "categoriedeposte", "typeposte", "positionstyp", "tipodeposicion"],
  account:["acctassignmentcat", "knttp", "accountassignmentcategory", "typedimputation", "categoriedimputation", "kontierungstyp"],
  costCenter:["costcenter", "kostl", "centredecouts", "centredecout", "costcentre", "kostenstelle", "centrodecoste"],
  rate:["exchangerate", "wkurs", "wechselkurs", "tauxdechange", "tipodecambio"],
  eur:["netordervalueeur", "valeurnetteeur", "valeurnetteeneur", "valeurnettecommandeeur", "netvalueeur"],
  openValue:["stilltobedeliveredvalue", "restealivrervaleur", "restealivrerenvaleur"],
  invoiceQty:["stilltobeinvoicedqty", "resteafacturerqte", "resteafacturerquantite"],
  invoiceValue:["stilltobeinvoicedvalue", "resteafacturervaleur"],
  complete:["deliverycompleted", "elikz", "livraisonfinale", "endlieferung"],
  deleted:["deletionindicator", "loekz", "indicateurdesuppression", "temoindesuppression", "codedesuppression", "loschkennzeichen"],
  returned:["returnsitem", "retpo", "postederetour", "retour", "returnitem", "retourenposition"],
  agreement:["outlineagreement", "konnr", "contratcadre", "rahmenvertrag"],
  creator:["createdby", "ernam", "creepar", "erstelltvon"],

  target:["perancode","codeperan"],department:["department","service","serviceutilisateur"],
  order:["numcde","docdachat", "numerodecommande","ebeln","bestellung","einkaufsbeleg","docachat","documentdachats","purchaseorder","purchasingdoc","pedido","commande","purchasingdocument","documentachat","documentdachat","ncommande","order","ponumber"],
  line:["lig","poste", "bestellposition","ebelp","position","purchasingdocumentitem","purchaseorderitem","postecommande","posicion","poste","ligne","lignecommande","poitem","orderline","lineno"],
  item:["codeart","matnr","materialnummer","referencearticle","codigoarticulo","artref","refart","article","codearticle","material","materialnumber","itemcode","sku"],
  vendor:["codefour","suppliernumber", "nfournisseur","lifnr","lieferant","proveedor","vendorcode","fournisseur","supplier","vendor","codefournisseur","suppliercode"],
  infoRecord:["infnr","fia","ficheinfoachat","ficheinfoachats","purchasinginforec","purchasinginforecord","inforecord","inforec"],
  vendorCombined:[],itemCombined:[],
  label:["designationarticle","designationdelarticle","itemdescription","materialdescription","txz01","kurztext","descripcion","designation","description","textesuccinct","shorttext","libelle"],
  street:["stras","street","rue","adresse","streetaddress"],postcode:["pstlz","postcode","zipcode","codepostal","postalcode"],
  city:["ort01","ville","city","localite"],country:["land1","pays","country","countrykey"],
  phone:["telf1","telephone","phone","telephone1"],email:["smtpaddr","email","courriel","emailaddress"],
  siren:["siren","nsiren"],siret:["siret","nsiret"],vat:["tva","stceg","vatnumber","vatregistrationnumber","tvaintracommunautaire"],terms:["zterm","paymentterms","conditionsdepaiement"],
  incoterm:["inco1","incoterms","incoterm"],industry:["brsch","industry","branche","secteur"],
  name:["nomfour","nameofvendor","nameofsupplier","nomfournisseur", "nomdufournisseur", "vendorname","name1","nom1","nom","name","raisonsociale","suppliername"],
  site:["werks","werk","centro","division","site","plant"],
  qty:["qtecde","qtecommandee", "quantitecommande","menge","bestellmenge","cantidad","quantite","qty","quantity","quantitecommandee","orderquantity"],
  unit:["orderunit", "unitedecommande", "bestellmengeneinheit","meins","bestellmengeneinheit","unite","unit","uom","unitedecommande"],
  amount:["montantht","netordervalue", "valeurnettecommande", "netorderamount", "nettobestellwert","netwr","nettowert","valorneto","montant","netvalue","valeurnette","montantnet","amount"],
  currency:["waers","wahrung","moneda","devise","currency"],
  date:["datecde","datedocument","bedat","belegdatum","documentdate","datedudocument","fechadocumento","date","datecommande","orderdate","postingdate","datecomptable"],
  receipt:["mblnr","materialbeleg","documentarticle","materialdocument","bonreception","receipt"],
  position:["zeile","materialbelegposition","postereception","receiptline","materialdocumentitem"],
  year:["mjahr","materialbelegjahr","exercice","materialdocumentyear","annee","year"],
  open:["stilltobedeliveredqty","stilltobedeliveredqtyunit","offenemenge","restealivrerqte","restealivrer","openquantity","openqty"],
  receivedQty:["qterecue","quantiterecue","receivedquantity","quantityreceived","qtyreceived"],
  deliveredOn:["datelivreelle","datelivraisonreelle","datedelivraisonreelle","actualdeliverydate"],
  acceptedOn:["datelivacceptee","datelivraisonacceptee","datedelivraisonacceptee","confirmeddeliverydate","accepteddeliverydate"],
  statisticalOn:["slfdt","datelivstat","datelivstatistique","datelivraisonstatistique","datedelivraisonstatistique","statisticsrelevantdeliverydate","statisticaldeliverydate"],
  projectNo:["numaffaire","naffaire","numeroaffaire","numerodaffaire","projectnumber","jobnumber"],
  due:["datelivprev","datedelivraison", "eindt", "lieferdatum","echeance","datedelivraison","deliverydate"],
  unitPrice:["puht","prixunitaireht","prixunitairehorstaxe","prixunitairehorstaxes","unitpriceexclvat"],
  discount:["remisepct","remisepourcent","discountpct","discountpercent"],
  price:["netpr","nettopreis","prixnet","netprice"],
  per:["peinh","preiseinheit","par","priceunit"],
} as const;
export const dimensions = ["projectNo","docType","docCategory","purchOrg","buyerGroup","planner","company","site","storage","costCenter","materialGroup","groupName","itemCategory","account","complete","deleted","returned","agreement","incoterm","terms","creator","currency","unit","vendor","item"] as const;
export type Field = keyof typeof fields;
export const required = {
  orders:["order","line"], book:["order","line","open"], suppliers:["vendor"],
  items:["item"], receipts:["receipt","position","year"]
} satisfies Record<string,Field[]>;
export type Kind = keyof typeof required;
export type Mapping = Field|"ignore"|"";
export type Profile = {
  formats:import("./formats.ts").Layout;
  site:string;source:string;variant:string;kind:Kind;header:number;
  headers:string[];map:Mapping[];itemScope:string;vendorScope:string;version:number;
};
const key = (s:string)=>s.normalize("NFC").trim().toLowerCase().replace(/\s+/gu," ");
export function suggest(label:string):Mapping {
  const clean=key(label).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  return (Object.keys(fields) as Field[]).find(k=>(fields[k] as readonly string[]).includes(clean)) ?? "";
}
const primaveraFields:Record<string,Mapping>={
  tipodoc:"docType",serie:"ignore",numdoc:"order",datadoc:"date",fornecedor:"vendor",nome:"name",
  numlinha:"line",artigo:"item",descricao:"label",familia:"materialGroup",unidade:"unit",
  quantidade:"qty",precunit:"unitPrice",desconto1:"discount",totalliquido:"amount",taxaiva:"ignore",
  moeda:"currency",condpag:"terms",dataentrega:"due",quantsatisfeita:"receivedQty",estado:"deleted"
};
export function primaveraColumns(headers:string[]){
  const names=headers.map(h=>key(h).normalize("NFD").replace(/[\u0300-\u036f]/g,""));
  if(!["tipodoc","serie","numdoc","numlinha","datadoc","fornecedor","totalliquido"].every(h=>names.includes(h)))return;
  return {names,type:names.indexOf("tipodoc"),series:names.indexOf("serie"),number:names.indexOf("numdoc")};
}
const sageFields:Record<string,Mapping>={
  purchaseorderno:"order",lineno:"line",purchaseorderdate:"date",vendorno:"vendor",vendorname:"name",
  itemcode:"item",itemcodedesc:"label",productline:"materialGroup",unitofmeasure:"unit",quantityordered:"qty",
  unitcost:"unitPrice",extensionamt:"amount",quantityreceived:"receivedQty",requireddate:"due",
  lastreceiptdate:"deliveredOn",orderstatus:"deleted",warehousecode:"storage",termscode:"terms",currencycode:"currency"
};
export function sageOrders(headers:string[]){
  const names=headers.map(key);
  return ["purchaseorderno","lineno","vendorno","quantityordered","extensionamt"].every(h=>names.includes(h));
}
const bcFields:Record<string,Mapping>={
  "n° bc":"order","date bc":"date",fournisseur:"name",pays:"country","code fournisseur":"vendor",
  "catégorie":"materialGroup","désignation / article":"label","qté":"qty","unité":"unit",devise:"currency",
  "montant ht (devise)":"amount","taux pln/eur":"rate","équiv. ht (eur)":"eur","livraison prévue":"due",statut:"deleted"
};
export function singleBC(headers:string[]){
  const names=headers.map(key);
  return ["n° bc","date bc","code fournisseur","montant ht (devise)","statut"].every(h=>names.includes(h))
    && !headers.some(h=>suggest(h)==="line") && names.every(h=>Object.hasOwn(bcFields,h));
}
function contextMap(headers:string[]) {
  if(singleBC(headers))return headers.map(h=>bcFields[key(h)]);
  if(sageOrders(headers))return headers.map(h=>Object.hasOwn(sageFields,key(h))?sageFields[key(h)]:suggest(h));
  const pt=primaveraColumns(headers);
  if(pt)return pt.names.map((n,i)=>Object.hasOwn(primaveraFields,n)?primaveraFields[n]:suggest(headers[i]));
  const basic=headers.map(suggest);
  const orders=basic.includes("order")&&basic.includes("line");
  return basic.map((field,i)=>field || (orders&&key(headers[i])==="famille"?"materialGroup":"") || (basic.includes("order") && key(headers[i])==="item" ? "line" : ""));
}
export function identify(headers:string[]):Kind|"" {
  const found=contextMap(headers);
  if (found.includes("receipt")) return "receipts";
  if(singleBC(headers))return "orders";
  if (found.includes("order") && found.includes("line")) return found.includes("open") && !(found.includes("amount") && found.includes("qty") && (found.includes("vendor")||found.includes("name")))?"book":"orders";
  if (found.includes("order") || found.includes("line")) return "";
  if (found.includes("vendor") && !found.includes("item") && found.includes("name")) return "suppliers";
  if (found.includes("item") && !found.includes("vendor")) return "items";
  return "";
}
export function reconcile(headers:string[],profile?:Profile) {
  const now=headers.map(key), old=profile?.headers.map(key) ?? [];
  const unique=(list:string[],name:string)=>!!name && list.indexOf(name)===list.lastIndexOf(name) && list.includes(name);
  const added=headers.filter((_,i)=>!old.includes(now[i]));
  const removed=profile?.headers.filter((_,i)=>!now.includes(old[i])) ?? [];
  const ambiguous=now.some(n=>!unique(now,n));
  const proposed=contextMap(headers);
  const map=headers.map((label,i)=>{
    const n=now[i];
    if (!unique(now,n)) return "";
    if (profile) return unique(old,n) ? profile.map[old.indexOf(n)] : "";
    return proposed[i];
  });
  return {map,added,removed,ambiguous,exact:!!profile&&!ambiguous&&!added.length&&!removed.length};
}
export function mapped(map:Mapping[],field:Mapping){
  return map.includes(field) || (field==="vendor" && map.includes("vendorCombined")) ||
    (field==="item" && map.includes("itemCombined"));
}
// Combined columns are explicitly selected, never inferred from a numeric name.
export function splitReference(raw:string){
  const pair=/^(\S+)\s+(.+)$/u.exec(raw.trim());
  if(!pair||pair[1].length>80||pair[2].length>200)return;
  return {code:pair[1],name:pair[2]};
}
export function duplicates(map:Mapping[]) {
  if(map.includes("unitPrice")&&(map.includes("price")||map.includes("per")))return true;
  if(map.includes("vendorCombined")&&map.includes("name") ||
     map.includes("itemCombined")&&map.includes("label"))return true;
  return map.some((v,i)=>v!=="" && v!=="ignore" && map.indexOf(v)!==i);
}

export function suggestMapping(headers:string[],sample:string[][]){
  const proposed=reconcile(headers).map;
  const i=proposed.indexOf("name");
  if(i>=0 && !proposed.includes("vendor") && proposed.includes("order") && proposed.includes("docType")){
    const values=sample.map(r=>r[i]?.trim()).filter(Boolean);
    if(values.length>=2 && values.every(v=>/^\d+\s+\S/.test(v)))proposed[i]="vendorCombined";
  }
  if(identify(headers)==="orders"&&!proposed.includes("deleted")&&headers.some(h=>key(h)==="num_cde")){
    const status=headers.findIndex(h=>key(h)==="statut");
    if(status>=0)proposed[status]="deleted";
  }
  return proposed;
}
