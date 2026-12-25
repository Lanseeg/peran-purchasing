import {motion,useReducedMotion} from "framer-motion";
import {useContext} from "react";
import {Display} from "./Personal";
import type {LucideIcon} from "lucide-react";

export async function minimizeWindow(node:HTMLElement|null,enabled:boolean,finish:()=>void){
  if(!node||!enabled||matchMedia("(prefers-reduced-motion: reduce)").matches)return finish();
  if(node.dataset.minimizing)return;
  node.dataset.minimizing="true";
  const rect=node.getBoundingClientRect();
  const footer=document.querySelector(".shell > footer")?.getBoundingClientRect();
  const y=(footer?footer.top+footer.height/2:innerHeight)-rect.top-rect.height/2;
  const animation=node.animate([
    {transform:"translateY(0px) scale(1)",opacity:1},
    {transform:"translateY("+y+"px) scale(.16)",opacity:0}
  ],{duration:240,easing:"cubic-bezier(.4,0,.7,1)",fill:"none"});
  try{
    await animation.finished;
    if(node.isConnected)finish();
  }catch{
    // An unmounted window can cancel its animation.
  }finally{delete node.dataset.minimizing;}
}

export function WindowTask({title,Icon,restore}:{title:string;Icon:LucideIcon;restore:()=>void}){
  const reduced=useReducedMotion();
  const enabled=useContext(Display).animations&&!reduced;
  return <motion.button className="window-task" type="button" title={title} aria-label={title} onClick={restore}
    initial={enabled?{opacity:0,y:7,scale:.92}:false} animate={{opacity:1,y:0,scale:1}}
    whileHover={enabled?{y:-2,scale:1.025}:undefined} whileTap={enabled?{scale:.97}:undefined}
    transition={{duration:.17}}><Icon size={16}/><span>{title}</span></motion.button>;
}
