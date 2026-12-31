import {useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {ArrowLeft,Folder,FolderOpen,ChevronRight} from "lucide-react";
import {destinations} from "./spend-classification";
import type {Segment} from "../db/segments";

export function BranchPicker({nodes,value,onPick,disabled=false}:{disabled?:boolean;nodes:Segment[];value:string;onPick:(id:string)=>void}){
  const {t}=useTranslation();
  const [folder,enter]=useState("");
  const ref=useRef<HTMLDetailsElement>(null);
  const paths=destinations(nodes).filter(p=>p.active);
  const usable=new Set(paths.map(p=>p.id));
  const parent=(n:Segment)=>n.treeParent||n.parent||"";
  const children=nodes.filter(n=>usable.has(n.id)&&parent(n)===folder).sort((a,b)=>a.name.localeCompare(b.name));
  const parents=new Set(nodes.filter(n=>usable.has(n.id)).map(parent));
  const here=nodes.find(n=>n.id===folder);
  function accept(id:string){onPick(id);if(ref.current){ref.current.open=false;ref.current.querySelector("summary")?.focus();}}
  return <details className="sp-folders" inert={disabled} ref={ref} onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.open=false;}}>
    <summary><FolderOpen size={16}/>{paths.find(p=>p.id===value)?.name??t("spChoose")}</summary>
    {here&&<div><button type="button" aria-label={t("spUp")} title={t("spUp")} onClick={()=>enter(parent(here))}><ArrowLeft size={16}/></button>
      <button type="button" onClick={()=>accept(folder)}>{t("spHere")} · {paths.find(p=>p.id===folder)?.name}</button></div>}
    <section>{children.map(n=><div key={n.id}>
      <button type="button" aria-pressed={n.id===value} title={t("spChoose")} onClick={()=>accept(n.id)}>
        <Folder size={17} fill="currentColor"/>{n.name}</button>
      {parents.has(n.id)&&<button type="button" title={t("spOpenFolder")+" · "+n.name} aria-label={t("spOpenFolder")+" · "+n.name}
        onClick={()=>enter(n.id)}><ChevronRight size={17}/></button>}
    </div>)}</section>
  </details>;
}
