import {statusChoices,type StatusRule} from "../imports/status-rules";
import {motion,useReducedMotion} from "framer-motion";
import {useContext} from "react";
import {Display} from "./Personal";
import {useId,useLayoutEffect,useRef,useState} from "react";
import {useImportTranslation} from "./useImportTranslation";
import {Check,ClipboardList,Euro,Info,Layers,Package,Search,Truck,Users,X} from "lucide-react";
import {fieldGroup,fieldGroups} from "../imports/field-groups";
import {duplicates,fields,type Field,type Mapping} from "../imports/models";

const icons=[ClipboardList,Euro,Package,Users,Layers,Truck];
const groups=Object.entries(fieldGroups);
const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g,"");

type Props={requiredFields:Mapping[];index:number;headers:string[];map:Mapping[];examples:string[];initial:Mapping;statusMode?:boolean;statusRules?:StatusRule[];orders?:boolean;choose:(value?:Mapping,rules?:StatusRule[])=>void};
export function FieldPicker({requiredFields,index,headers,map,examples,initial,choose,statusMode,statusRules,orders}:Props){
  const {t}=useImportTranslation();
  const id=useId();
  const dialog=useRef<HTMLDialogElement>(null);
  const reduced=useReducedMotion();
  const animate=useContext(Display).animations&&!reduced;
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const stopHover=()=>clearTimeout(timer.current);
  const [leaving,leave]=useState<{value?:Mapping}>();
  function finish(value?:Mapping){
    stopHover();
    if(value==="deleted"&&orders&&rules.length&&!editingFlags){editFlags(true);return;}
    if(!animate)choose(value,value==="deleted"&&editingFlags?rules:undefined);
    else if(!leaving)leave({value});
  }
  const [editingFlags,editFlags]=useState(!!statusMode);
  const [rules,setRules]=useState(()=>statusChoices(examples,statusRules));
  const current=map[index];
  const [tab,open]=useState(fieldGroup(current&&current!=="ignore"?current:initial));
  const [search,query]=useState("");
  const [hover,preview]=useState<Field>();
  const label=(k:Field)=>t("field_"+k);
  const term=normalize(search);
  const matches=(k:Field)=>!term||[k,label(k),...fields[k],...(k===initial?[headers[index]]:[])].some(v=>normalize(v).includes(term));
  const visible:Field[]=groups.flatMap(([key,keys])=>term||key===tab?(keys as Field[]).filter(matches):[]);
  const hint=visible.find(k=>k===hover)??visible.find(k=>k===current)??visible.find(k=>k===initial)??visible[0];
  const other=(k:Field)=>map.findIndex((v,i)=>i!==index&&duplicates([v,k]));
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>{clearTimeout(timer.current);el.close();};
  },[]);
  function activate(key:string){
    stopHover();
    if(key===tab&&!search)return;
    open(key);query("");preview(undefined);
    dialog.current?.querySelector(".field-results")?.scrollTo(0,0);
  }
  return <dialog className="field-picker" ref={dialog} aria-labelledby={id}
    onPointerDown={e=>e.stopPropagation()}
    onClick={e=>{e.stopPropagation();if(e.target===dialog.current)finish();}}
    onCancel={e=>{e.stopPropagation();e.preventDefault();finish();}}>
    <motion.div className="field-body" layoutRoot inert={!!leaving}
      initial={animate?{opacity:0,y:-10,scale:.98}:false}
      animate={leaving?{opacity:0,y:-6,scale:.99}:{opacity:1,y:0,scale:1}}
      transition={!animate?{duration:0}:leaving?{duration:.12}:{type:"spring",stiffness:420,damping:32}}
      onAnimationComplete={()=>{if(leaving)choose(leaving.value,leaving.value==="deleted"&&editingFlags?rules:undefined);}}>
      <header><strong id={id}>{index+1} · {headers[index]}</strong>
        <button type="button" aria-label={t("close")} onClick={()=>finish()}><X size={18}/></button>
      </header>
      {!!examples.length&&<small className="field-examples">{examples.slice(0,3).map(v=>v.slice(0,60)).join(" · ")}</small>}
      {editingFlags?<div className="status-menu">
        <strong>{t("field_deleted")}</strong><small>{t(map.includes("receivedQty")||map.includes("open")?"flagQuantities":"flagGuide")}</small>
        <div className="field-results">
          {rules.map((r,i)=><label className="receipt-rule" key={r.value}>
            <span>{r.value}</span>
            <select name={"status-"+i} value={r.deleted?"deleted":r.receipt??""}
              onChange={e=>{
                const choice=e.target.value;
                setRules(rules.map((v,j)=>i===j?{value:v.value,deleted:choice==="deleted",
                  receipt:choice==="full"||choice==="none"?choice:undefined}:v));
              }}>
              <option value="">{t("flagKeep")}</option>
              {!map.includes("receivedQty")&&!map.includes("open")&&<>
                <option value="full">{t("flagFull")}</option>
                <option value="none">{t("flagNone")}</option>
              </>}
              <option value="deleted">{t("flagExclude")}</option>
            </select>
          </label>)}
        </div>
        <footer><button type="button" onClick={()=>editFlags(false)}>← {t("fieldGroups")}</button>
          <button type="button" disabled={!rules.length||rules.length>100} onClick={()=>finish("deleted")}>{t("saveEntry")}</button></footer>
      </div>:<>
      <label className="field-search"><Search size={16}/>
        <input type="search" value={search} aria-label={t("search")} placeholder={t("fieldSearch")}
          onChange={e=>{query(e.target.value);preview(undefined);}}/>
      </label>
      <div className="field-tabs" role="tablist" aria-label={t("fieldGroups")}>
        {groups.map(([key],i)=>{
          const Icon=icons[i];
          return <button key={key} type="button" role="tab" id={id+key} aria-controls={id+"panel"}
            onPointerEnter={e=>{
              stopHover();
              if(e.pointerType==="mouse"&&!search&&key!==tab&&!leaving)
                timer.current=setTimeout(()=>activate(key),90);
            }}
            onPointerLeave={stopHover}
            aria-selected={!term&&tab===key} tabIndex={key===tab?0:-1}
            onKeyDown={e=>{
              const next=({ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:groups.length-1} as Record<string,number>)[e.key];
              if(next===undefined)return;
              e.preventDefault();
              const k=groups[(next+groups.length)%groups.length][0];
              activate(k);document.getElementById(id+k)?.focus();
            }} onClick={()=>activate(key)}>
              {!term&&tab===key&&<motion.span aria-hidden className="field-slider" layoutId={animate?id+"slider":undefined} transition={{type:"spring",stiffness:490,damping:36}}/>}
              <Icon size={16}/>{t("mapTab_"+key)}</button>;
        })}
      </div>
      <motion.div initial={animate?{opacity:0,y:-9}:false} animate={{opacity:1,y:0}}
        transition={animate?{type:"spring",stiffness:440,damping:32}:{duration:0}} key={term?"search":tab} className="field-results" id={id+"panel"} role="tabpanel" aria-labelledby={term?undefined:id+tab} aria-label={term?t("search"):undefined}>
        {!visible.length&&<small>{t("noField")}</small>}
        {visible.map((k,i)=>{
          const used=other(k);
          const required=requiredFields.includes(k);
          const priority=required?"mappingRequired":orders&&k==="materialGroup"?"mappingClassification":"";
          const suggested=k===initial;
          return <motion.div key={k} initial={animate&&!term?{opacity:0,y:5}:false} animate={{opacity:1,y:0}}
            transition={{duration:animate ? .16 : 0,delay:animate&&!term?(i%3)*.035+Math.min(3,Math.floor(i/3))*.014:0}} className="field-choice" data-active={current===k} onMouseEnter={()=>preview(k)} onFocus={()=>preview(k)}>
            <button type="button" aria-pressed={current===k} aria-describedby={hint===k?id+"help":undefined}
              title={t("help_"+k)} onClick={()=>finish(k)}>
              <span>{label(k)}
                {(priority||suggested)&&<small className="field-priority">{[priority&&t(priority),suggested&&t("mappingSuggested")].filter(Boolean).join(" · ")}</small>}
                {used>=0&&<small>{t("fieldUsed")} · {headers[used]}</small>}</span>
              {current===k&&<Check size={15}/>}
            </button>
            <button type="button" title={t("help_"+k)} aria-label={t("help_"+k)} onClick={()=>preview(k)}><Info size={14}/></button>
          </motion.div>;
        })}
      </motion.div>
      <div className="field-help" id={id+"help"} aria-live="polite">
        {hint&&<><strong>{label(hint)}</strong><small>{t("help_"+hint)}</small></>}
      </div>
      <footer>
        <button type="button" onClick={()=>finish("")}>{t("erpReview")}</button>
        <button type="button" onClick={()=>finish("ignore")}>{t("erpIgnore")}</button>
      </footer></>}
    </motion.div>
  </dialog>;
}
