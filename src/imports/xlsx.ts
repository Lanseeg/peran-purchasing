import {strFromU8,strToU8,unzipSync,zipSync} from "fflate";
import read,{readSheetNames} from "read-excel-file/web-worker";

// Some exporters write blank text cells without an <is> element. Preserve
// the cell reference and style so a blank never shifts neighbouring columns.
function normalizeEmptyText(xml:string){
  return xml.replace(/<c\b[^>]*(?:\/>|>\s*<\/c>)/g,cell=>
    cell.replace(/\s+t\s*=\s*(?:"inlineStr"|'inlineStr')/,""));
}

// Keep the workbook styles and shared strings. Build only a small worksheet DOM
// at a time for flat, single-sheet reports. Cell values still use the XLSX reader.
export async function readReport(file:File,sheet:number,progress?:(percent:number)=>void){
  let expanded=0;
  const parts=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    expanded+=entry.originalSize;
    if(expanded>192*1024*1024)throw Error("size");
    return true;
  }});
  const sheets=await readSheetNames(file);
  const files=Object.keys(parts).filter(k=>/^xl\/worksheets\/[^/]+\.xml$/.test(k));
  const path=files[0];
  if(sheets.length!==1||files.length!==1||parts[path].length<3_000_000){
    if(files.some(k=>parts[k].length>24_000_000))throw Error("size");
    let changed=false;
    for(const k of files){
      const original=strFromU8(parts[k]);
      const fixed=normalizeEmptyText(original);
      if(fixed!==original){parts[k]=strToU8(fixed);changed=true;}
    }
    const source=changed?zipSync(parts,{level:0}).buffer as ArrayBuffer:file;
    return {sheets,rows:await read(source,{sheet,trim:false})};
  }
  const xml=normalizeEmptyText(strFromU8(parts[path]));
  const start=xml.match(/<sheetData\b[^>]*>/);
  if(!start||start.index===undefined||!xml.includes("</sheetData>"))throw Error("layout");
  const prefix=xml.slice(0,start.index+start[0].length).replace(/<dimension\b[^>]*\/>/,"");
  const data=xml.slice(start.index+start[0].length,xml.indexOf("</sheetData>"));
  const rows:unknown[][]=[];
  let block="",first=0,last=0,offset=0;
  async function flush(){
    if(!block)return;
    parts[path]=strToU8(prefix+block+"</sheetData></worksheet>");
    const bytes=zipSync(parts,{level:0});
    const slice=await read(bytes.buffer as ArrayBuffer,{sheet,trim:false});
    if(slice.length>last-first+1)throw Error("layout");
    while(rows.length<first-1)rows.push([]);
    rows.push(...slice);
    block="";
  }
  for(const match of data.matchAll(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)){
    if(data.slice(offset,match.index).trim())throw Error("layout");
    offset=match.index+match[0].length;
    const n=Number(match[0].match(/^<row\b[^>]*?\sr="(\d+)"/)?.[1]);
    if(!Number.isInteger(n)||n<=last||n>60030)throw Error("size");
    if(block&&(n-first>=700||block.length>2_000_000)){
      await flush();
      progress?.(Math.floor(100*match.index/data.length));
    }
    if(!block)first=n;
    last=n;
    block+=match[0].replace(/<(row|c)\b[^>]*>/g,tag=>tag.replace(/\sr="([A-Z]*)(\d+)"/,(_,col:string,index:string)=>{
      if(+index!==n||col.length>2||(col.length===2&&col>"ET"))throw Error("size");
      return ' r="'+col+(n-first+1)+'"';
    }));
  }
  if(data.slice(offset).trim())throw Error("layout");
  await flush();
  progress?.(100);
  const width=rows.reduce((n,r)=>Math.max(n,r.length),0);
  for(const r of rows)while(r.length<width)r.push(null);
  return {sheets,rows};
}
