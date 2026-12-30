import {extract,prepare} from "./batch.ts";
import type {Profile} from "./models.ts";
import Papa from "papaparse";
import {readReport} from "./xlsx";

import {findHeader,scan,columnExamples} from "./formats.ts";
import type {Mapping} from "./models.ts";
let records:unknown[][]=[];
let sampled=0,examples:string[][]=[];
export type Preview = {header:number;encoding:string;sheets:string[];count:number;rows:string[][];width:number};
self.onmessage=async ({data}:{data:{file:File;sheet:number}|{profile:Profile;newSite?:import("./site").ImportSite}|{header:number;map:Mapping[];token:string;swap:boolean}})=>{
  try {
    if("profile" in data){
      const rows=extract(records,data.profile);
      const {issues,duplicates,entries}=prepare(rows,data.profile);
      const orderExamples=rows[0]?.primaSeries?[...new Map(entries.map(({v})=>[v.order?.split("/").slice(0,2).join("/"),v.order])).values()].filter(Boolean).slice(0,3):undefined;
      self.postMessage({draft:{orderExamples,newSite:data.newSite,profile:data.profile,rows,issues,duplicates}});
      return;
    }
    if("token" in data){
      if(sampled!==data.header){
        examples=columnExamples(records,data.header,data.map.length);
        sampled=data.header;
      }
      const siteIndex=data.map.indexOf("site"),counts=new Map<string,number>();
      if(siteIndex>=0)for(let i=data.header;i<records.length;i++){
        const code=String(records[i][siteIndex]??"").trim().toUpperCase();
        if(code)counts.set(code,(counts.get(code)??0)+1);
      }
      const statusIndex=data.map.indexOf("deleted"),statuses=new Set<string>();
      if(statusIndex>=0)for(let i=data.header;i<records.length&&statuses.size<=100;i++){
        const value=String(records[i][statusIndex]??"").trim().toUpperCase();
        if(value)statuses.add(value);
      }
      self.postMessage({token:data.token,result:{...scan(records,data.header,data.map,data.swap),examples,statuses:[...statuses],siteCounts:[...counts]}});
      return;
    }
    const {file,sheet}=data;
    let encoding="XLSX";
    if (!file.size || file.size>12*1024*1024) throw Error("size");
    let rows:unknown[][],sheets:string[]=[];
    if (/\.xlsx$/i.test(file.name)) {
      ({sheets,rows}=await readReport(file,sheet,percent=>self.postMessage({percent})));
    } else if (/\.csv$/i.test(file.name)) {
      const bytes=new Uint8Array(await file.arrayBuffer());
      encoding=bytes[0]===255&&bytes[1]===254?"UTF-16LE":bytes[0]===254&&bytes[1]===255?"UTF-16BE":"UTF-8";
      let raw:string;
      try {raw=new TextDecoder(encoding,{fatal:true}).decode(bytes);}
      catch {
        if(encoding!=="UTF-8") throw Error();
        encoding="Windows-1252";
        raw=new TextDecoder(encoding).decode(bytes);
      }
      if(raw.includes("\0")) throw Error();
      let parsed=Papa.parse<string[]>(raw,{delimitersToGuess:[";",",","\t"]});
      if(parsed.errors.some(e=>e.code==="UndetectableDelimiter")){
        // Report titles often have no delimiter. Compare complete candidate header rows.
        let best=0;
        for(const delimiter of [";","\t",","]){
          const sample=Papa.parse<string[]>(raw,{delimiter,preview:31}).data;
          const fields=sample[findHeader(sample)-1]?.length??0;
          if(fields>best){best=fields;parsed=Papa.parse<string[]>(raw,{delimiter});}
        }
      }
      if(parsed.errors.length) throw Error();
      rows=parsed.data;
    } else throw Error();
    while(rows.length && rows[rows.length-1].every(x=>!String(x??"").trim())) rows.pop();
    const width=rows.reduce((n,r)=>Math.max(n,r.length),0);
    if (rows.length<2 || rows.length>60030 || width>150 || !width) throw Error("size");
    // Send only the header candidates and examples, never the entire workbook.
    records=rows;sampled=0;
    const preview:Preview={header:findHeader(rows),encoding,sheets,count:rows.length,width,rows:rows.slice(0,35).map(row=>
      Array.from({length:width},(_,i)=>row[i] instanceof Date ? row[i].toISOString().slice(0,10) : String(row[i]??"")))};
    self.postMessage(preview);
  } catch(e) { self.postMessage({error:e instanceof Error&&e.message==="size"?"erpSize":"erpError"}); }
};
