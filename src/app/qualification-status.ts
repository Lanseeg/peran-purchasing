import type {TechnicalDoc} from "../db/technical";
import type {Decision} from "../db/qualifications";

export function status(d:Decision,today:string,inactive:boolean){
  if(inactive)return "review";
  if(d.decision!=="approved")return d.decision;
  if(!d.starts||d.starts>today)return "future";
  if(!d.expires)return "approved";
  if(d.expires<today)return "expired";
  return Date.parse(d.expires)-Date.parse(today)<=30*86400000?"soon":"approved";
}

export function histories(records:Decision[]){
  const groups=new Map<string,Decision[]>();
  for(const d of records){
    const key=JSON.stringify([d.supplier,d.document,d.kind,d.scope,...(d.item?[d.item]:[])]);
    const group=groups.get(key);
    if(group)group.push(d);else groups.set(key,[d]);
  }
  return Array.from(groups.values(),rows=>rows.sort((a,b)=>b.revision-a.revision));
}

export const reference=(d:TechnicalDoc)=>[d.issuer,d.code,d.edition].join(" \u00b7 ");
