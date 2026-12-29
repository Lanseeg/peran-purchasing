import {motion,MotionConfig,LayoutGroup} from "framer-motion";
import {useId,useEffect,useLayoutEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {Minus,Plus} from "lucide-react";
import type {Segment} from "../db/segments";
import type {Classify} from "./Segmentation";

type Props={nodes:Segment[];active?:string;busy:boolean;save?:Classify;visit:(n:Segment)=>void;moved:()=>void};
export function FamilyTree({nodes,active,busy,save,visit,moved}:Props){
  const group=useId();
  const {t}=useTranslation();
  const [zoom,scale]=useState(1);
  const canvas=useRef<HTMLDivElement>(null);
  const pivot=useRef<{x:number;y:number;previous:number}|null>(null);
  function magnify(step:number,x?:number,y?:number){
    const el=canvas.current;
    if(!el)return;
    const rect=el.getBoundingClientRect();
    pivot.current={x:x===undefined?el.clientWidth/2:x-rect.left,y:y===undefined?el.clientHeight/2:y-rect.top,previous:zoom};
    scale(step===0?1:Math.max(.45,Math.min(2.5,Math.round((zoom+step)*100)/100)));
  }
  useLayoutEffect(()=>{
    const el=canvas.current,point=pivot.current;
    if(!el||!point)return;
    const factor=zoom/point.previous;
    el.scrollLeft=(el.scrollLeft+point.x)*factor-point.x;
    el.scrollTop=(el.scrollTop+point.y)*factor-point.y;
    pivot.current=null;
  },[zoom]);
  const [drag,grab]=useState<Segment>();
  const [over,highlight]=useState("");
  const [issue,fail]=useState("");
  const [collapsed,fold]=useState<string[]>([]);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const cancel=()=>clearTimeout(timer.current);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const children=new Map<string|null,Segment[]>();
  for(const n of nodes)if(!n.archived){
    const group=children.get(n.parent)??[];
    group.push(n);children.set(n.parent,group);
  }
  async function change(n:Segment,name:string,parent=n.parent){
    if(!save||busy||!name.trim()||(name.trim()===n.name&&parent===n.parent))return;
    const error=await save({...n,parent,name:name.trim(),operation:parent===n.parent?"rename":"move"});
    fail(error||"");
    if(!error&&parent!==n.parent)moved();
  }
  function card(n:Segment):React.ReactNode{
    const child=children.get(n.id)??[];
    const closed=collapsed.includes(n.id);
    const accepts=drag&&drag.parent!==n.id&&((drag.level==="category"&&n.level==="family")||(drag.level==="sub"&&n.level==="category"));
    return <li key={n.id}>
      <motion.div layout layoutId={n.id} transition={{duration:.26}} className="branch-card" data-level={n.level}
        data-target={!!accepts} data-over={over===n.id} data-current={active===n.id}
        onDragOver={e=>{if(accepts){e.preventDefault();highlight(n.id);}}}
        onDragLeave={()=>highlight("")}
        onDrop={e=>{
          e.preventDefault();highlight("");grab(undefined);
          if(drag&&accepts)void change(drag,drag.name,n.id);
        }}>
        <button type="button" disabled={busy} title={[n.name,...(n.sources??[])].join(" · ")}
          draggable={!!save&&!busy&&n.level!=="family"}
          onDragStart={e=>{cancel();e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",n.id);grab(n);}}
          onDragEnd={()=>{grab(undefined);highlight("");}}
          onClick={e=>{cancel();if(!save||!e.detail)visit(n);else timer.current=setTimeout(()=>visit(n),330);}}
          onDoubleClick={()=>{cancel();if(save)void change(n,window.prompt(t("spRename"),n.name)??"");}}>
          <strong>{n.name}</strong>{!!n.sources?.length&&<small>{n.sources.join(" · ")}</small>}<small>{n.items} {t("item")} · {n.lines??0} {t("orderLines")}</small>
        </button>
        {!!child.length&&<button type="button" aria-expanded={!closed} aria-label={n.name}
          onClick={()=>fold(closed?collapsed.filter(k=>k!==n.id):[...collapsed,n.id])}>
          {closed?<Plus size={14}/>:<Minus size={14}/>}</button>}
      </motion.div>
      {!closed&&child.length>0&&<ul>{child.map(card)}</ul>}
    </li>;
  }
  return <MotionConfig reducedMotion="user"><LayoutGroup id={group}><div className="branch-board">
    <div className="branch-zoom">
      <button onClick={()=>magnify(-.15)} aria-label="−"><Minus size={14}/></button>
      <button onClick={()=>magnify(0)}>{Math.round(zoom*100)} %</button>
      <button onClick={()=>magnify(.15)} aria-label="+"><Plus size={14}/></button>
      <small>{t("treeZoom")}</small>
      {issue&&<span role="alert">{t(issue)}</span>}
    </div>
    <div className="branch-canvas" ref={canvas} title={t("treeZoom")}
      onClickCapture={e=>{
        if(!e.ctrlKey&&!e.metaKey)return;
        e.preventDefault();e.stopPropagation();cancel();
        magnify(e.shiftKey?-.2:.2,e.clientX,e.clientY);
      }}
      onDoubleClickCapture={e=>{if(e.ctrlKey||e.metaKey)e.stopPropagation();}}><ul style={{zoom}}>{children.get(null)?.map(card)}</ul></div>
  </div></LayoutGroup></MotionConfig>;
}
