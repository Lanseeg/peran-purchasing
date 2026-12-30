import {normalizeYear,dateText,numberText} from "./formats.ts";
import {singleBC,primaveraColumns,splitReference,reconcile,type Field,type Profile} from "./models.ts";

export type InputRow={n:number;primaSeries?:[string,string];values:Partial<Record<Field,string|number>>};
export function extract(rows:unknown[][],p:Profile) {
  const headers=Array.from(rows[p.header-1]??[],x=>String(x??""));
  const {map,exact}=reconcile(headers,p);
  if(!exact) throw Error("layout");
  const pt=p.kind==="orders"?primaveraColumns(headers):undefined;
  const out:InputRow[]=[];
  for(let i=p.header;i<rows.length;i++){
    const row=rows[i];
    if(!row.some(x=>String(x??"").trim())) continue;
    if(row.slice(headers.length).some(x=>String(x??"").trim())) throw Error("layout");
    const values:InputRow["values"]={};
    map.forEach((field,j)=>{
      if(!field||field==="ignore") return;
      const v=["date","due","acceptedOn","statisticalOn","deliveredOn"].includes(field)
        ?normalizeYear(row[j],p.formats.yearDayFirst):row[j];
      values[field]=v instanceof Date?v.toISOString().slice(0,10):typeof v==="number"?v:String(v??"").trim();
    });
    // Keep series even when it has no standalone destination field.
    if(pt&&map[pt.number]==="order"){
      out.push({n:i+1,values,primaSeries:[String(row[pt.type]??"").trim(),String(row[pt.series]??"").trim()]});
    }else out.push({n:i+1,values});
  }
  return out;
}
type Clean=Partial<Record<Field,string>>;
export type Entry={n:number;key:string;v:Clean};
export type Issue={n:number;reason:string;field?:string};
const needed:Record<Profile["kind"],Field[]>={
  items:["item"],suppliers:["vendor"],orders:["order","line","vendor","date","qty","unit","amount","currency"],
  book:["order","line","open","unit"],receipts:["receipt","position","year","order","line","date","qty","unit"]
};
export function prepare(input:InputRow[],p:Profile){
  if(!Array.isArray(input)||!input.length||input.length>60000) throw Error("size");
  const issues:Issue[]=[],duplicates:number[]=[],groups=new Map<string,Entry[]>();
  let last=p.header;
  const single=p.kind==="orders"&&p.headers&&singleBC(p.headers)&&!p.map.includes("line");
  const pt=p.kind==="orders"&&p.headers&&primaveraColumns(p.headers);
  for(const {n,values,primaSeries} of input){
    if(!Number.isInteger(n)||n<=last||n>60030||!values) throw Error("layout");
    last=n;
    const v:Clean={};
    for(const field of p.map){
      if(!field||field==="ignore") continue;
      const raw=values[field];
      if(raw===undefined||raw==="") continue;
      if(typeof raw!=="string" && typeof raw!=="number") throw Error("layout");
      let text=String(raw).trim();
      if(!text) continue;
      if(text.length>500 || /[\x00-\x1f]/.test(text)){issues.push({n,reason:"invalid",field});continue;}
      if(["date","due","acceptedOn","statisticalOn","deliveredOn"].includes(field)){
        const a=dateText(text,"dmy"),b=dateText(text,"mdy");
        text=(p.formats.calendar==="mdy"?b:p.formats.calendar==="dmy"||a===b?a:null)??"";
      }
      if(["qty","receivedQty","open","amount","unitPrice","discount","price","per","rate","eur","invoiceQty","invoiceValue","openValue"].includes(field)){
        const a=numberText(raw,"comma"),b=numberText(raw,"dot");
        text=(p.formats.decimal==="dot"?b:p.formats.decimal==="comma"||a===b?a:null)??"";
        if(!/^[+-]?\d{1,18}(?:\.\d{1,6})?$/.test(text)) text="";
        else text=text.replace(/^\+/,"").replace(/^(-?)0+(?=\d)/,"$1").replace(/(\.\d*?)0+$/,"$1").replace(/\.$/,"");
      }
      if(["line","position","per","year"].includes(field)){
        text=/^\d+$/.test(text)&&+text>0&&+text<=2147483647?String(+text):"";
        if(field==="year" && text.length!==4) text="";
      }
      if(["unit","currency","site"].includes(field)) text=text.toUpperCase();
      if(field==="currency" && !/^[A-Z]{3}$/.test(text)) text="";
      if(!text) issues.push({n,reason:"invalid",field});
      else v[field]=text;
    }
    for(const [combined,code,title] of [["vendorCombined","vendor","name"],["itemCombined","item","label"]] as const){
      const raw=v[combined];
      if(!raw)continue;
      const pair=splitReference(raw);
      if(!pair || (v[code] && v[code]!==pair.code) || v[title]){
        issues.push({n,reason:"invalid",field:combined});
        continue;
      }
      v[code]=pair.code;
      v[title]=pair.name;
      delete v[combined];
    }
    for(const field of ["siren","siret"] as const){
      const id=v[field]?.replace(/\s/g,"");
      if(id){
        if(!/^\d+$/.test(id)||id.length!==(field==="siren"?9:14))issues.push({n,reason:"invalid",field});
        v[field]=id;
      }
    }
    if(v.siret&&v.siren&&!v.siret.startsWith(v.siren))issues.push({n,reason:"invalid",field:"siren"});
    if(v.siret)v.siren=v.siret.slice(0,9);
    if(p.kind==="orders"&&!p.map.includes("currency")&&p.formats.currency&&/^[A-Z]{3}$/.test(p.formats.currency))v.currency=p.formats.currency;
    // Identical canonical key in the browser preview and server simulation.
    if(pt&&v.order){
      if(p.map[pt.number]!=="order"||!Array.isArray(primaSeries)||primaSeries.length!==2||
         !primaSeries.every(s=>typeof s==="string"&&s.trim()&&s.length<=80&&!/[\x00-\x1f]/.test(s)))delete v.order;
      else v.order=[...primaSeries,v.order].map(encodeURIComponent).join("/");
    }
    if(single)v.line="1";
    for(const field of needed[p.kind]) if(!v[field]) issues.push({n,reason:"missing",field});
    if(p.kind==="orders"){
      if(p.site==="*" && (!v.site||v.site==="*"||v.site.length>60))issues.push({n,reason:"missing",field:"site"});
      if(v.discount&&(Number(v.discount)<0||Number(v.discount)>100))issues.push({n,reason:"invalid",field:"discount"});
      if(v.unitPrice&&!v.price){
        // Millionths for source values, eight fractional digits for the stored net price.
        const micro=(s:string)=>{const [a,b=""]=s.replace(/^-/,"").split(".");return BigInt(a+b.padEnd(6,"0"));};
        const net=(micro(v.unitPrice)*(BigInt(100000000)-micro(v.discount??"0"))+BigInt(500000))/BigInt(1000000);
        const digits=net.toString().padStart(9,"0");
        v.price=(v.unitPrice.startsWith("-")&&net!==BigInt(0)?"-":"")+(digits.slice(0,-8)+"."+digits.slice(-8)).replace(/0+$/,"").replace(/\.$/,"");
        v.per="1";
      }
      if(v.receivedQty&&Number(v.receivedQty)<0)issues.push({n,reason:"invalid",field:"receivedQty"});
      if(v.deleted&&p.formats.statuses?.length){
        const flag=p.formats.statuses.find(s=>s.value.toUpperCase()===v.deleted!.toUpperCase());
        if(!flag)issues.push({n,reason:"invalid",field:"deleted"});
        else if(flag.deleted)v.deleted="X";
        else {
          delete v.deleted;
          if(flag.receipt&&!p.map.includes("receivedQty")&&!p.map.includes("open")){
            v.receivedQty=flag.receipt==="full"?v.qty:"0";
          }
        }
      }else if(v.deleted&&p.headers?.[p.map.indexOf("deleted")]?.trim().toUpperCase()==="STATUT"){
        const status=v.deleted.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
        if(["SOLDEE","PARTIELLE","EN COURS"].includes(status))delete v.deleted;
        else if(status==="ANNULEE")v.deleted="X";
      }
      for(const field of ["deleted","returned"] as const){
        const flag=v[field]?.toUpperCase();
        if(flag && !(field==="deleted"?["L","X"]:["X"]).includes(flag))issues.push({n,reason:"invalid",field});
        if(flag)v[field]=flag;
      }
      if(v.returned) for(const field of ["amount","eur"] as const){
        const a=v[field]; if(a && a!=="0" && !a.startsWith("-"))v[field]="-"+a;
      }
    }
    if(v.site&&v.site!==p.site && !(p.kind==="orders" && p.site==="*")) issues.push({n,reason:"site"});
    if(p.kind==="orders" && (Number(v.qty)<=0 || (!!v.price!==!!v.per))) issues.push({n,reason:"priceQty"});
    if(p.kind==="receipts" && Number(v.qty)===0 || p.kind==="book" && Number(v.open)<0) issues.push({n,reason:"invalid",field:"qty"});
    const key=JSON.stringify(p.kind==="items"?[v.item]:p.kind==="suppliers"?[v.vendor]:
      p.kind==="receipts"?[v.year,v.receipt,v.position]:[v.order,v.line]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push({n,key,v});
  }
  const entries:Entry[]=[];
  for(const group of groups.values()){
    if((single&&group.length>1)||new Set(group.map(x=>JSON.stringify(x.v))).size>1){
      for(const row of group) issues.push({n:row.n,reason:"conflict"});
    } else {entries.push(group[0]);duplicates.push(...group.slice(1).map(x=>x.n));}
  }
  return {entries,duplicates,issues};
}
