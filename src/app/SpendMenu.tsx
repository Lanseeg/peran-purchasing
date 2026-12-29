import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {MapPin,EllipsisVertical,ChevronDown,type LucideIcon} from "lucide-react";

export function SpendMenu({icon:Icon,label,children,filtered}:{filtered?:boolean;icon:LucideIcon;label:string;children:ReactNode}){
  const [open,show]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const id=useId();
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{
      if(!root.current?.contains(event.target as Node))show(false);
    };
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  function close(){show(false);trigger.current?.focus({preventScroll:true});}
  return <div ref={root} className={Icon===EllipsisVertical?"sp-picker sp-more":Icon===MapPin?"sp-picker site-picker"+(filtered?" is-filtered":""):"sp-picker"}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))show(false);}}
    onKeyDown={e=>{if(open&&e.key==="Escape"){e.stopPropagation();close();}}}>
    <button type="button" ref={trigger} title={label} aria-label={label} aria-expanded={open}
      aria-controls={open?id:undefined} onClick={()=>show(!open)}>
      <Icon size={20}/>{Icon!==EllipsisVertical&&<ChevronDown size={15}/>}
    </button>
    {open&&<div id={id} role="group" aria-label={label} className="sp-options"
      onClick={e=>{if((e.target as Element).closest("button:not(:disabled)"))close();}}>
      {children}
    </div>}
  </div>;
}
