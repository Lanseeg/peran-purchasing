import type {Field} from "./models.ts";

export const fieldGroups = {
  documents:["order","line","date","docType","docCategory","agreement","creator","deleted","returned"],
  money:["currency","unitPrice","discount","amount","price","per","eur","rate","openValue","invoiceValue","terms"],
  products:["item","label","itemCombined","infoRecord","qty","unit","target"],
  suppliers:["vendor","name","vendorCombined","siren","siret","vat","industry","street","postcode","city","country","email","phone"],
  classification:["projectNo","materialGroup","groupName","itemCategory","account","costCenter","buyerGroup","planner","department","purchOrg","company","site","storage"],
  deliveries:["receivedQty","deliveredOn","due","acceptedOn","statisticalOn","receipt","position","year","open","complete","invoiceQty","incoterm"]
} satisfies Record<string,Field[]>;

export function fieldGroup(field:string){
  return Object.entries(fieldGroups).find(([,keys])=>(keys as string[]).includes(field))?.[0]??"documents";
}
