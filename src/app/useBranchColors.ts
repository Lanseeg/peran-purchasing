import {useCallback,useMemo,useSyncExternalStore} from "react";
import type {Segment} from "../db/segments";

const event="peran:branch-color";
function subscribe(notify:()=>void){
  window.addEventListener(event,notify);
  window.addEventListener("storage",notify);
  return ()=>{window.removeEventListener(event,notify);window.removeEventListener("storage",notify);};
}
function parse(raw:string){
  const colors=new Map<string,string>();
  try{
    for(const [id,value] of Object.entries(JSON.parse(raw))){
      if(typeof value==="string"&&/^#[a-f0-9]{6}$/i.test(value))colors.set(id,value);
    }
  }catch{/* Ignore corrupt preferences. */}
  return colors;
}
export function useBranchColors(org:string,user:string,nodes:Segment[]){
  const key="peran.tree.colors.v1."+user+"."+org;
  const read=useCallback(()=>{try{return localStorage.getItem(key)??"{}";}catch{return "{}";}},[key]);
  const raw=useSyncExternalStore(subscribe,read,()=>"{}");
  const direct=useMemo(()=>parse(raw),[raw]);
  const inherited=useMemo(()=>{
    const parents=new Map(nodes.map(n=>[n.id,n.treeParent??n.parent]));
    const out=new Map<string,string>();
    for(const node of nodes){
      let id:string|null=node.id;
      for(let depth=0;id&&depth<nodes.length;depth++){
        const color=direct.get(id);
        if(color){out.set(node.id,color);break;}
        id=parents.get(id)??null;
      }
    }
    return out;
  },[direct,nodes]);
  function assign(id:string,color?:string){
    const next=parse(read());
    if(color)next.set(id,color);else next.delete(id);
    try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(next)));}
    catch{return false;}
    window.dispatchEvent(new Event(event));
    return true;
  }
  return {direct,inherited,assign};
}
