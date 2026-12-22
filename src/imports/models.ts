export const fields = {
  target:["perancode","codeperan"],department:["department","service","serviceutilisateur"],
  order:["ebeln","bestellung","einkaufsbeleg","docachat","documentdachats","purchaseorder","purchasingdoc","pedido","commande","purchasingdocument","documentachat","documentdachat","ncommande","order","ponumber"],
  line:["ebelp","position","purchasingdocumentitem","purchaseorderitem","postecommande","posicion","poste","ligne","lignecommande","poitem","orderline","lineno"],
  item:["matnr","materialnummer","referencearticle","codigoarticulo","artref","refart","article","codearticle","material","materialnumber","itemcode","sku"],
  vendor:["lifnr","lieferant","proveedor","vendorcode","fournisseur","supplier","vendor","codefournisseur","suppliercode"],
  label:["txz01","kurztext","descripcion","designation","description","textesuccinct","shorttext","libelle"],
  street:["stras","street","rue","adresse","streetaddress"],postcode:["pstlz","postcode","zipcode","codepostal","postalcode"],
  city:["ort01","ville","city","localite"],country:["land1","pays","country","countrykey"],
  phone:["telf1","telephone","phone","telephone1"],email:["smtpaddr","email","courriel","emailaddress"],
  vat:["stceg","vatnumber","vatregistrationnumber","tvaintracommunautaire"],terms:["zterm","paymentterms","conditionsdepaiement"],
  incoterm:["inco1","incoterms","incoterm"],industry:["brsch","industry","branche","secteur"],
  name:["name1","nom1","nom","name","raisonsociale","suppliername"],
  site:["werks","werk","centro","division","site","plant"],
  qty:["menge","bestellmenge","cantidad","quantite","qty","quantity","quantitecommandee","orderquantity"],
  unit:["meins","bestellmengeneinheit","unite","unit","uom","unitedecommande"],
  amount:["netwr","nettowert","valorneto","montant","netvalue","valeurnette","montantnet","amount"],
  currency:["waers","wahrung","moneda","devise","currency"],
  date:["bedat","belegdatum","documentdate","datedudocument","fechadocumento","date","datecommande","orderdate","postingdate","datecomptable"],
  receipt:["mblnr","materialbeleg","documentarticle","materialdocument","bonreception","receipt"],
  position:["zeile","materialbelegposition","postereception","receiptline","materialdocumentitem"],
  year:["mjahr","materialbelegjahr","exercice","materialdocumentyear","annee","year"],
  open:["stilltobedeliveredqty","stilltobedeliveredqtyunit","offenemenge","restealivrerqte","restealivrer","openquantity","openqty"],
  due:["echeance","datedelivraison","deliverydate"],
  price:["netpr","nettopreis","prixnet","netprice"],
  per:["peinh","preiseinheit","par","priceunit"],
} as const;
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
function contextMap(headers:string[]) {
  const basic=headers.map(suggest);
  return basic.map((field,i)=>field || (basic.includes("order") && key(headers[i])==="item" ? "line" : ""));
}
export function identify(headers:string[]):Kind|"" {
  const found=contextMap(headers);
  if (found.includes("receipt")) return "receipts";
  if (found.includes("order") && found.includes("line")) return found.includes("open")?"book":"orders";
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
export function duplicates(map:Mapping[]) {
  return map.some((v,i)=>v!=="" && v!=="ignore" && map.indexOf(v)!==i);
}
