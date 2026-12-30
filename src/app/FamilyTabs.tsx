import {AnimatePresence,motion,useReducedMotion} from "framer-motion";
import {Folders,Waypoints,ListChecks} from "lucide-react";
import {useContext,useId,useState,type ReactNode} from "react";
import {useTranslation} from "react-i18next";
import {Display} from "./Personal";

const tabs=[["catalog","catalogLabel",Folders],["groups","groupLinks25",Waypoints],["rules","classificationTab",ListChecks]] as const;
type Props={active:string;choose:(key:string)=>void;locked:boolean;count:number;children:ReactNode};
export function FamilyTabs({active,choose,locked,count,children}:Props){
  const id=useId();
  const {t,i18n}=useTranslation();
  const reduced=useReducedMotion();
  const animate=useContext(Display).animations&&!reduced;
  const [direction,slide]=useState(1);
  function visit(i:number){
    const key=tabs[i][0];
    if(locked||active===key)return;
    slide(i>tabs.findIndex(([k])=>k===active)?1:-1);
    choose(key);
  }
  return <div className="family-switch">
    <div role="tablist" aria-label={t("families")} className="family-track">
      {tabs.map(([key,label,Icon],i)=><button type="button" key={key} role="tab" id={id+key}
        aria-controls={id+"panel"} aria-selected={active===key} tabIndex={active===key?0:-1}
        disabled={locked&&active!==key} onClick={()=>visit(i)}
        onKeyDown={e=>{
          const next=({ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2} as Record<string,number>)[e.key];
          if(next===undefined||locked)return;
          e.preventDefault();visit(next);document.getElementById(id+tabs[next][0])?.focus();
        }}>
        {active===key&&<motion.span aria-hidden className="family-highlight" layoutId={animate?id+"slider":undefined}
          transition={{type:"spring",stiffness:435,damping:36}}/>}
        <Icon size={16} aria-hidden/><span>{t(label)}</span>
        {key==="rules"&&<b>{count.toLocaleString(i18n.language)}</b>}
      </button>)}
    </div>
    <div id={id+"panel"} role="tabpanel" aria-labelledby={id+active}>
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div key={active} className="family-panel" custom={direction}
          variants={{start:(d:number)=>({opacity:.55,x:14*d}),end:(d:number)=>({opacity:0,x:-10*d,transition:{duration:.09}})}}
          initial={animate?"start":false} animate={{opacity:1,x:0}} exit={animate?"end":undefined}
          transition={{duration:.18,ease:"easeOut"}}>{children}</motion.div>
      </AnimatePresence>
    </div>
  </div>;
}
