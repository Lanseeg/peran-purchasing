import {motion,useAnimate,useReducedMotion,AnimatePresence} from "framer-motion";
import {useContext,useId,useLayoutEffect,useState,type ReactNode} from "react";
import type {LucideIcon} from "lucide-react";
import {useTranslation} from "react-i18next";
import {Display} from "./Personal";

type Entry=readonly [string,LucideIcon,string,string,number?];
type Props={items:readonly Entry[];active:string;select:(key:string)=>void;busy?:boolean;children?:ReactNode};

export function MegaTabs({items,active,select,busy,children}:Props){
  const {t}=useTranslation();
  const id=useId();
  const reduced=useReducedMotion();
  const animated=useContext(Display).animations&&!reduced;
  const [scope,animate]=useAnimate<HTMLDivElement>();
  const [hint,show]=useState("");
  const tip=items.find(([key])=>key===hint);
  // Animate the existing panel so that a tab change never resets the import worker.
  useLayoutEffect(()=>{
    if(!animated||!scope.current)return;
    const transition=animate(scope.current,{opacity:[0.5,1],y:[6,0]},{duration:.2,ease:"easeOut"});
    return ()=>{transition.complete();};
  },[active,animated,animate,scope]);
  function activate(key:string){
    show("");
    if(!busy&&key!==active)select(key);
  }
  return <>
    <div className="mega-nav">
      <div role="tablist" aria-label={items.map(x=>t(x[2])).join(" · ")} className="mega-track" data-count={items.length}>
        {items.map(([key,Icon,label,help,count],i)=><button type="button" key={key} id={id+key}
          aria-controls={children?id+"panel":undefined} aria-selected={active===key} role="tab"
          aria-description={t(help)} tabIndex={active===key?0:-1} disabled={busy}
          onPointerEnter={e=>{if(e.pointerType==="mouse")show(key);}} onPointerLeave={()=>show("")}
          onFocus={e=>{if(e.target.matches(":focus-visible"))show(key);}} onBlur={()=>show("")}
          onKeyDown={e=>{
            if(e.key==="Escape"&&hint){e.preventDefault();e.stopPropagation();show("");return;}
            const pos=({ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:items.length-1} as Record<string,number>)[e.key];
            if(pos===undefined)return;
            e.preventDefault();
            const next=items[(pos+items.length)%items.length][0];
            activate(next);document.getElementById(id+next)?.focus();
          }} onClick={()=>activate(key)}>
          {active===key&&<motion.span aria-hidden className="mega-indicator" layoutId={animated?id+"indicator":undefined}
            transition={{type:"spring",stiffness:480,damping:36}}/>}
          <Icon size={17} aria-hidden/><span>{t(label)}</span>{count!==undefined&&<b>{count}</b>}
        </button>)}
      </div>
      <AnimatePresence>
        {tip&&!busy&&<motion.div key={hint} role="tooltip" className="mega-hint"
          initial={animated?{opacity:0,y:-4}:false} animate={{opacity:1,y:0}} exit={{opacity:0,transition:{duration:.08,delay:0}}}
          transition={{duration:animated ? .13 : 0,delay:animated ? .16 : 0}}>{t(tip[3])}</motion.div>}
      </AnimatePresence>
    </div>
    {children&&<div ref={scope} id={id+"panel"} role="tabpanel" aria-labelledby={id+active} className="mega-body">{children}</div>}
  </>;
}
