import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ChevronRight} from "lucide-react";
import {useTranslation} from "react-i18next";
import {hiddenSteps} from "./trail-fit";

export function WindowTrail({home,labels,visit,shortcut,disabled=false}:{
  home:ReactNode;labels:string[];visit:(index:number)=>void;shortcut?:ReactNode;disabled?:boolean;
}){
  const {t}=useTranslation();
  const root=useRef<HTMLDivElement>(null);
  const [cut,collapse]=useState(0);
  const signature=JSON.stringify(labels);
  useLayoutEffect(()=>{
    const row=root.current!;
    const sizes=row.querySelector<HTMLElement>(".trail-sizes")!;
    function measure(){
      const fixed=Array.from(row.children).filter(el=>el.matches("button:not(.trail-link)"))
        .reduce((sum,el)=>sum+el.getBoundingClientRect().width+4,0);
      const widths=Array.from(sizes.children,el=>el.getBoundingClientRect().width+4);
      collapse(hiddenSteps(widths,row.clientWidth-fixed,48));
    }
    const observer=new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(sizes);
    measure();
    return ()=>observer.disconnect();
  },[signature,!!shortcut]);
  const start=Math.min(cut,Math.max(0,labels.length-1));
  return <div ref={root} className="trail window-trail" onKeyDown={e=>e.stopPropagation()}>
    {home}
    {start>0&&<label className="trail-more" title={t("trailMore")} onPointerDown={e=>e.stopPropagation()}
      onDoubleClick={e=>e.stopPropagation()}>
      <ChevronRight size={14}/><span aria-hidden>…</span>
      <select name="trail-level" aria-label={t("trailMore")} disabled={disabled} value="" onChange={e=>visit(Number(e.target.value))}>
        <option value="" disabled>{t("trailMore")}</option>
        {labels.slice(0,start).map((text,i)=><option key={i} value={i}>{text}</option>)}
      </select>
    </label>}
    {labels.map((text,i)=>i<start?null:<button key={i} className="trail-link" title={text} disabled={disabled}
      aria-current={i===labels.length-1?"page":undefined} onClick={()=>visit(i)}>
      <ChevronRight size={14}/><span>{text}</span>
    </button>)}
    {shortcut}
    <span className="trail-sizes" aria-hidden>{labels.map((text,i)=><span key={i}>{text}</span>)}</span>
  </div>;
}
