import {suggest,identify,type Mapping} from "./models.ts";

export type DecimalMark="comma"|"dot";
export type Calendar="dmy"|"mdy";
export type Layout={yearDayFirst?:boolean;statuses?:import("./status-rules.ts").StatusRule[];currency?:string;decimal:DecimalMark|"";calendar:Calendar|""};
export function numberText(value:unknown,mark:DecimalMark):string|null {
  if(typeof value==="number") return Number.isFinite(value)?String(value):null;
  let s=String(value).trim().replace(/[\u00a0\u202f]/g," ");
  if(s.endsWith("-") && !/^[+-]/.test(s)) s="-"+s.slice(0,-1);
  const pattern=mark==="comma"
    ? /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)(?:,\d+)?$/
    : /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)(?:\.\d+)?$/;
  if(!pattern.test(s)) return null;
  return mark==="comma"?s.replace(/[. ]/g,"").replace(",","."):s.replace(/[, ]/g,"");
}
export function dateText(value:unknown,order:Calendar):string|null {
  if(value instanceof Date) return Number.isFinite(value.getTime())?value.toISOString().slice(0,10):null;
  const s=String(value).trim();
  const iso=/^(\d{4})([-/.]?)(\d{2})\2(\d{2})$/.exec(s);
  const local=/^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})$/.exec(s);
  if(!iso&&!local) return null;
  const [y,m,d]=iso?[+iso[1],+iso[3],+iso[4]]:
    [+local![4],+local![order==="dmy"?3:1],+local![order==="dmy"?1:3]];
  const date=new Date(Date.UTC(y,m-1,d));
  return y>=1000 && date.getUTCFullYear()===y && date.getUTCMonth()===m-1 && date.getUTCDate()===d
    ?date.toISOString().slice(0,10):null;
}
export function findHeader(rows:unknown[][]) {
  let best=1,score=1;
  rows.slice(0,Math.min(rows.length-1,30)).forEach((row,i)=>{
    const labels=row.map(v=>String(v??""));
    const points=new Set(labels.map(suggest).filter(Boolean)).size;
    const rank=points+(points>=2 && identify(labels)?2:0);
    if(rank>score){best=i+1;score=rank;}
  });
  return best;
}
type Example={row:number;column:number;raw:string;first:string|null;second:string|null};
function group(){
  return {count:0,native:0,a:0,b:0,sample:null as Example|null,badA:null as Example|null,badB:null as Example|null};
}
const yearPattern=/^(\d{4})([-/.]?)(\d{2})\2(\d{2})$/;
export function normalizeYear(value:unknown,swap=false){
  return swap&&typeof value==="string"?value.trim().replace(yearPattern,"$1$2$4$2$3"):value;
}
export function scan(rows:unknown[][],header:number,map:Mapping[],swap=false) {
  let yearSample:Example|undefined;
  const numbers=group(),dates=group();
  const relevant=map.flatMap((k,i)=>["amount","qty","receivedQty","open","unitPrice","discount","price","per","rate","eur","invoiceQty","invoiceValue","openValue","date","due","acceptedOn","statisticalOn","deliveredOn"].includes(k)?
    [{i,date:["date","due","acceptedOn","statisticalOn","deliveredOn"].includes(k)}]:[]);
  for(let n=header;n<rows.length;n++) for(const {i,date} of relevant){
    const value=rows[n][i];
    if(value==null || !String(value).trim()) continue;
    const g=date?dates:numbers;
    const parsed=date?normalizeYear(value,swap):value;
    const first=date?dateText(parsed,"dmy"):numberText(value,"comma");
    const second=date?dateText(parsed,"mdy"):numberText(value,"dot");
    g.count++;
    const native=date?value instanceof Date:typeof value==="number";
    if(native)g.native++;
    const example={row:n+1,column:i+1,raw:native&&date?(first??"—"):String(value).slice(0,80),first,second};
    if(date&&typeof value==="string"&&yearPattern.test(value.trim())&&!yearSample)yearSample=example;
    if(first===null){g.a++;g.badA??=example;}
    if(second===null){g.b++;g.badB??=example;}
    // Prefer a cell that distinguishes the formats, then a fractional number.
    if(!g.sample || (g.sample.first===g.sample.second && (first!==second ||
      (!date && first?.includes(".") && !g.sample.first?.includes("."))))) g.sample=example;
  }
  return {numbers,dates:{...dates,yearSample}};
}
export function columnExamples(rows:unknown[][],header:number,width:number){
  // Bound the preview, but look past repeated values and blank leading cells.
  return Array.from({length:width},(_,i)=>{
    const seen=new Set<string>();
    for(let n=header;n<rows.length && seen.size<20;n++){
      const v=rows[n][i];
      const text=v instanceof Date?v.toISOString().slice(0,10):String(v??"").trim();
      if(text)seen.add(text.slice(0,500));
    }
    return [...seen];
  });
}
export type Scan=ReturnType<typeof scan>;

export function interpretation(g:Scan["numbers"]){
  if(g.a && g.b)return "conflict";
  if(g.a)return "second";
  if(g.b)return "first";
  if(g.sample && g.sample.first!==g.sample.second)return "choose";
  return g.native===g.count?"native":"same";
}
