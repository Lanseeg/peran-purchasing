import {AnimatePresence,motion,useIsPresent,useReducedMotion} from "framer-motion";
import {useContext,useLayoutEffect,useRef,type ReactNode} from "react";
import {Display} from "./Personal";

function Pane({children,scroll}:{children:ReactNode;scroll:boolean}){
  const present=useIsPresent();
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(scroll)ref.current?.closest("dialog")?.scrollTo(0,0);
  },[scroll]);
  return <motion.div ref={ref} className="import-pane" inert={!present}
    initial={{opacity:0.75,y:8}} animate={{opacity:1,y:0,transition:{duration:.21,ease:"easeOut"}}}
    exit={{opacity:0,y:-5,transition:{duration:.13,ease:"easeIn"}}}>
    {children}
  </motion.div>;
}

export function ImportStep({stage,children,scroll=true}:{stage:string|number;children:ReactNode;scroll?:boolean}){
  const reduced=useReducedMotion();
  const {animations}=useContext(Display);
  const ref=useRef<HTMLDivElement>(null);
  const instant=reduced||!animations;
  useLayoutEffect(()=>{
    if(scroll&&instant)ref.current?.closest("dialog")?.scrollTo(0,0);
  },[instant,scroll,stage]);
  return instant?<div className="import-pane" ref={ref}>{children}</div>:
    // The first pane can mount empty while profiles load. Always start it visible.
    <AnimatePresence initial={false} mode="wait"><Pane key={stage} scroll={scroll}>{children}</Pane></AnimatePresence>;
}
