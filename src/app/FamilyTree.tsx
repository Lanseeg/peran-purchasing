import {useContext,useMemo,type CSSProperties} from "react";
import dynamic from "next/dynamic";
import {destinations} from "./spend-classification";
import {archiveLinks,directLeaves,descends,dropAction} from "./tree-actions";
const FlowBoard=dynamic(()=>import("./FlowBoard"),{ssr:false,loading:()=> <LoaderCircle className="tree-spinner"/>});
import {branchAmounts} from "./branch-amounts";
import {alignBranches} from "./flow-layout";
import {capturePositions} from "./FreeBoard";
import {FamilySpend} from "./FamilySpend";
import {useBranchColors} from "./useBranchColors";
import {DeskTools} from "./DeskTools";
import type {Footprint} from "../db/footprint";
import {AnimatePresence,motion,MotionConfig,LayoutGroup} from "framer-motion";
import {useId,useEffect,useLayoutEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {ChartNoAxesCombined,Layers,Network,ArrowDownWideNarrow,Database,RectangleHorizontal,Move,ChevronDown,ChevronRight,GripVertical,ChevronsDownUp,ChevronsUpDown,Archive,RotateCcw,Undo2,LoaderCircle,Minus,Plus,Check,X,Maximize,Minimize,PanelBottom,Pencil,ArrowUpRight} from "lucide-react";
import type {Segment,PromotionBranch} from "../db/segments";
import type {Classify} from "./Segmentation";

const reveal={initial:{opacity:0.3,y:-8},animate:{opacity:1,y:0},exit:{opacity:0,y:-6,pointerEvents:"none" as const},transition:{duration:.18}};
type Props={archiveRequest?:Segment;clearRequest:()=>void;nodes:Segment[];active?:string;busy:boolean;save?:Classify;visit:(n:Segment)=>void;moved:()=>void};
export function FamilyTree({archiveRequest,clearRequest,nodes:catalog,active,busy,save,visit,moved}:Props){
  const group=useId();
  const physical=useMemo(()=>new Map(catalog.map(n=>[n.id,n])),[catalog]);
  const nodes=useMemo(()=>catalog.map(n=>n.treeParent?{...n,parent:n.treeParent}:n),[catalog]);
  const {t,i18n}=useTranslation();
  const {organization,expectedUser,period,plant,plants,currency="EUR",jump,analyse}=useContext(DeskTools);
  const [layout,arrange]=useState("side");
  const [sort,orderBy]=useState("default");
  const colors=useBranchColors(organization,expectedUser,nodes);
  const [pair,compare]=useState<string[]>([]);
  const [grip,hold]=useState("");
  const [big,expand]=useState(false);
  const [theater,widen]=useState(false);
  const sizeAction=big?"shrinkTree":theater?"treeFullscreen":"treeTheater";
  async function openWindow(open:()=>void){
    cancel();
    if(board.current&&document.fullscreenElement===board.current){
      try{await document.exitFullscreen();}
      catch{fail("fullDenied");return;}
    }
    widen(false);
    open();
  }
  async function resizeTree(){
    try{
      if(big){await document.exitFullscreen();widen(false);}
      else if(theater)await board.current!.requestFullscreen();
      else widen(true);
    }catch{fail("fullDenied");}
  }
  const [editing,edit]=useState<Segment>();
  const [label,type]=useState("");
  const [pending,confirm]=useState<{from:Segment;archive?:boolean;split?:boolean;to?:Segment;action?:"move"|"merge"|"choose"|"nest";root?:string;absorb?:boolean}>();
  const [itemEdit,rename]=useState("");
  const [subset,choose]=useState<string[]>([]);
  useEffect(()=>{choose([]);select("");},[plant,period]);
  const [detail,select]=useState("");
  useEffect(()=>{select("");},[active]);
  const [limit,more]=useState(12);
  const [rows,setRows]=useState<Footprint[]>([]);
  const [loading,wait]=useState(true);
  const [broken,error]=useState(false);
  const [source,filter]=useState("");
  const [query,search]=useState("");
  const [kind,pick]=useState("supplier");
  const body=JSON.stringify({organization,expectedUser,action:"cardMetrics",section:"footprint",year:period,plant,currency});
  useEffect(()=>{
    const request=new AbortController();
    wait(true);setRows([]);error(false);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:request.signal})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(data=>{if(!request.signal.aborted)setRows(data);})
      .catch(()=>{if(!request.signal.aborted)error(true);})
      .finally(()=>{if(!request.signal.aborted)wait(false);});
    return ()=>request.abort();
  },[body,nodes]);
  const index=useMemo(()=>new Map(nodes.map(n=>[n.id,n])),[nodes]);
  const selected=index.get(detail||active||"");
  const [simplified,simplify]=useState(true);
  const direct=useMemo(()=>directLeaves(nodes),[nodes]);
  const articleLeaf=simplified&&selected?direct.get(selected.id)??selected.id:selected?.id;
  const [picked,pickItems]=useState<string[]>([]);
  type Move={items:Footprint[];source:string;target?:Segment};
  const itemDrag=useRef<Move|null>(null);
  const [itemMove,reviewItems]=useState<Move>();
  useEffect(()=>{pickItems([]);itemDrag.current=null;},[articleLeaf,body,nodes]);
  const sources=useMemo(()=>[...new Set(rows.map(r=>r.source).filter(Boolean))].sort(),[rows]);
  const erp=sources.includes(source)?source:"";
  const [free,setFree]=useState(false);
  const compact=!free&&layout==="compact";
  const totals=useMemo(()=>compact?branchAmounts(rows,index,erp,currency):undefined,[compact,rows,index,erp,currency]);
  const money=useMemo(()=>{
    const formats=new Map<string,Intl.NumberFormat>();
    return (value:number,iso:string)=>{
      if(!formats.has(iso))formats.set(iso,new Intl.NumberFormat(i18n.language,{style:"currency",currency:iso}));
      return formats.get(iso)!.format(value);
    };
  },[i18n.language]);
  const {stats,articles,common,itemCounts}=useMemo(()=>{
  const stats=new Map<string,number>();
  const itemCounts=new Map<string,Set<string>>();
  const shared=new Map<string,{row:Footprint;sites:Set<string>;erp:Set<string>}>();
  const articles=new Map<string,Footprint>();
  for(const r of rows){
    if(erp&&r.source!==erp)continue;
    let node=index.get(r.leaf),inside=!selected;
    while(node){
      if(node.id===selected?.id)inside=true;
      if(r.kind==="item"&&r.revision!=null&&(r.site||(!plant&&!erp&&!period))){
        let ids=itemCounts.get(node.id);
        if(!ids){ids=new Set();itemCounts.set(node.id,ids);}
        ids.add(r.id);
      }
      if(r.kind==="branch")stats.set(node.id,(stats.get(node.id)??0)+r.lines);
      node=node.parent?index.get(node.parent):undefined;
    }
    if(!inside)continue;
    if(r.kind==="item"&&r.leaf===articleLeaf&&r.revision!=null&&(r.site||(!plant&&!erp&&!period)))articles.set(r.id,r);
    if(!r.site||r.kind!==kind||(!plant&&subset.length&&!subset.includes(r.site)))continue;
    const entry=shared.get(r.id)??{row:r,sites:new Set<string>(),erp:new Set<string>()};
    entry.sites.add(r.location??r.site);
    entry.erp.add(r.source);shared.set(r.id,entry);
  }
  const common=[...shared.values()].filter(x=>x.sites.size>1||x.erp.size>1);
  return {stats,articles,common,itemCounts};
  },[rows,index,selected,articleLeaf,erp,plant,kind,subset,period]);
  const itemCount=(n:Segment)=>plant||erp||period||n.level==="sub"?(itemCounts.get(n.id)?.size??0):n.items;
  function begin(n:Segment){rename('');edit(n);type(n.name);fail("");}
  const [branches,plan]=useState<PromotionBranch[]>([]);
  function promote(n:Segment,absorb=false){
    const target=absorb?index.get(n.parent!)!.name:label.trim().replace(/ +/g," ");
    plan(nodes.filter(x=>x.parent===n.id&&!x.archived).map(({id,revision})=>({id,revision})));
    fail("");confirm({from:n,root:target,absorb});
  }
  const origin=index.get(pending?.from.parent??"");
  const promotionKey=pending?.absorb?"absorbNode":pending?.from.treeParent?"raiseOne":pending?.from.level==="sub"?"raiseSub":"raiseCategory";
  const invalidPlan=!!pending?.root&&!origin;
  function propose(from:Segment,to:Segment){
    const action=dropAction(from,to,index);
    if(action==="invalid")return;
    fail("");confirm({from,to,action});
  }
  function apply(){
    if(!pending)return;
    const from=physical.get(pending.from.id)!;
    if(!from||from.revision!==pending.from.revision){fail("segmentConflict");return;}
    const to=pending.to??(pending.archive?targets.find(n=>n.id===destination):undefined);
    if(to&&pending.action==="move")return perform({...from,operation:"move",parent:to.id});
    if(to&&pending.action==="nest")return perform({...from,operation:"nest",target:to.id,targetRevision:to.revision});
    if(pending.action==="choose")return;
    if(pending.archive&&destination&&!to){fail("segmentConflict");return;}
    return perform(to?{...from,operation:"merge",target:to.id,targetRevision:to.revision}
      :pending.split?{...from,operation:"split",children:splitChildren.map(n=>n.id+":"+n.revision)}
      :pending.archive?{...from,operation:"archive"}:{...from,operation:"promote",name:pending.root??from.name,absorb:pending.absorb,branches,parentRevision:origin?.revision??-1});
  }
  const positions=useRef(new Map<string,{x:number;y:number}>());
  const [zoom,scale]=useState(1);
  const canvas=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!detail||free||compact)return;
    const el=canvas.current;
    const card=el?.querySelector('[data-current="true"]');
    if(!el||!card)return;
    const rect=el.getBoundingClientRect(),box=card.getBoundingClientRect();
    const leaf=index.get(detail)?.level==="sub";
    el.scrollBy({left:box.left-rect.left-16,top:leaf?box.top-rect.top-66:0,behavior:"smooth"});
  },[detail,active]);
  const pivot=useRef<{x:number;y:number;previous:number}|null>(null);
  function magnify(step:number,x?:number,y?:number){
    const el=canvas.current;
    if(!el)return;
    if(free){scale(step===0?1:Math.max(.45,Math.min(2.5,zoom+step)));return;}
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
  const selectedItems=picked.flatMap(id=>articles.get(id)??[]);
  const itemTargets=useMemo(()=>itemMove?destinations(catalog).filter(p=>p.active&&p.id!==itemMove.source):[],[catalog,itemMove]);
  function reviewMove(move:Move,target?:Segment){
    if(!save||busy||working||target?.archived||target?.id===move.source)return;
    cancel();fail("");reviewItems({...move,target});
  }
  const visibleItems=[...articles.values()].filter(r=>([r.code,r.external_code,r.name].join(" ")).toLowerCase().includes(query.toLowerCase()));
  const [drag,grab]=useState<Segment>();
  const [over,highlight]=useState("");
  const [issue,fail]=useState("");
  const board=useRef<HTMLDivElement>(null);
  const [working,spin]=useState(false);
  const [adding,add]=useState<Segment|null>();
  const [newName,write]=useState("");
  const [destination,send]=useState("");
  const [people,show]=useState<{admin:boolean;token?:string;people:{id:string;email:string;assigned:boolean;inherited:boolean}[]}>();
  const [reload,recheck]=useState(0);
  const [undoing,undo]=useState("");
  const [savingBuyer,assign]=useState(false);
  const pan=useRef<{x:number;y:number;left:number;top:number}|undefined>(undefined);
  useEffect(()=>{
    function sync(){expand(document.fullscreenElement===board.current);}
    document.addEventListener("fullscreenchange",sync);
    return ()=>document.removeEventListener("fullscreenchange",sync);
  },[]);
  useEffect(()=>{
    const el=canvas.current;
    if(!el||free)return;
    const wheel=(e:WheelEvent)=>{
      if((e.target as Element).closest(".branch-grip:active,select,input"))return;
      if(!e.deltaY||compact&&!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();
      magnify(e.deltaY<0?.12:-.12,e.clientX,e.clientY);
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[zoom,free,compact]);
  useEffect(()=>{
    if(archiveRequest){fail("");undo("");add(undefined);confirm({from:archiveRequest,archive:true});send("");clearRequest();board.current?.scrollIntoView({block:"start"});}
  },[archiveRequest]);
  const family=selected?.level==="family"?selected.id:undefined;
  useEffect(()=>{
    const c=new AbortController();
    show(undefined);
    fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:c.signal,
      body:JSON.stringify({organization,expectedUser,action:"administration",section:"tree",family})})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(data=>{if(!c.signal.aborted)show(data);})
      .catch(()=>{if(!c.signal.aborted)fail("orgUnavailable");});
    return ()=>c.abort();
  },[organization,expectedUser,family,nodes,reload]);
  async function toggleBuyer(id:string){
    if(!people?.admin||savingBuyer||!family)return;
    assign(true);fail("");
    const current=people.people.filter(m=>m.assigned).map(m=>m.id).sort();
    const buyers=current.includes(id)?current.filter(v=>v!==id):[...current,id];
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({organization,expectedUser,action:"administration",change:{kind:"scope",family,buyers,previous:current.join()}})});
      if(!response.ok)fail("ADMIN_STALE");
    }catch{fail("orgUnavailable");}
    finally{recheck(n=>n+1);assign(false);}
  }
  const splitChildren=nodes.filter(n=>!n.archived&&n.parent===pending?.from.id);
  const links=pending?.archive?Object.entries(archiveLinks(physical.get(pending.from.id)??pending.from,splitChildren.length)).filter(([,n])=>n>0):[];
  const needsTransfer=links.length>0||issue==="treeTarget";
  const targets=nodes.filter(n=>pending&&!descends(n,pending.from.id,index)&&n.level===pending.from.level&&n.id!==pending.from.id&&!n.archived&&
    (!n.parent||!index.get(n.parent)?.archived&&!index.get(index.get(n.parent)?.parent??"")?.archived));
  function startCreate(n:Segment|null){add(n);write("");fail("");}
  async function perform(change:Parameters<Classify>[0]){
    if(!save||busy||working)return;
    spin(true);fail("");
    try{
      const err=await save(change);
      if(err){fail(err);undo("");return;}
      reviewItems(undefined);pickItems([]);confirm(undefined);undo("");edit(undefined);select("");add(undefined);send("");moved();
    }finally{spin(false);}
  }
  const [collapsed,fold]=useState<string[]>([]);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const cancel=()=>clearTimeout(timer.current);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const children=new Map<string|null,Segment[]>();
  for(const n of nodes)if(!n.archived){
    if((erp||plant)&&!loading&&!broken&&!!n.lines&&!stats.has(n.id))continue;
    const group=children.get(n.parent)??[];
    group.push(n);children.set(n.parent,group);
  }
  if(simplified)for(const id of direct.keys())children.delete(id);
  if(sort!=="default"){
    const byName=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
    const count=(n:Segment)=>sort==="items"?itemCount(n):sort==="lines"?(stats.get(n.id)??0):0;
    for(const siblings of children.values())siblings.sort((a,b)=>count(b)-count(a)||byName.compare(a.name,b.name));
  }
  const roots=children.get(null)??[];
  const available=new Set<string>();
  function include(n:Segment){
    available.add(n.id);
    children.get(n.id)?.forEach(include);
  }
  roots.forEach(include);
  const pinned=pair.flatMap(id=>available.has(id)?[index.get(id)!]:[]);
  const comparing=pinned.length===2;
  function place(from:string,to:string){
    if(from===to){compare([]);return;}
    cancel();
    const related=(a:string,b:string)=>{
      return descends(index.get(a)!,b,index);
    };
    if(related(from,to)||related(to,from)){fail("treeRelated");return;}
    compare([to,from]);fail("");highlight("");hold("");
    fold(old=>old.filter(id=>id!==to&&id!==from));
    canvas.current?.scrollTo(0,0);
  }
  const visibleBranches:Segment[]=[];
  function appendBranch(n:Segment){
    visibleBranches.push(n);
    if(!collapsed.includes(n.id))children.get(n.id)?.forEach(appendBranch);
  }
  if(free)roots.forEach(appendBranch);
  const [resetLayout,realign]=useState(0);
  function toggleFree(){
    cancel();hold("");grab(undefined);highlight("");compare([]);
    if(!free){
      if(compact){
        roots.forEach(appendBranch);
        for(const [id,p] of alignBranches(visibleBranches,new Map()))if(!positions.current.has(id))positions.current.set(id,p);
      }else capturePositions(canvas.current,zoom,positions.current);
      const width=canvas.current?.clientWidth;
      if(width&&width<360)scale(Math.min(zoom,Math.max(.45,(width-38)/318)));
    }
    setFree(!free);
  }
  const summaryNodes=comparing?pinned:[selected&&available.has(selected.id)?selected:undefined];
  async function change(n:Segment,name:string,parent=n.parent){
    if(name.trim()===n.name&&parent===n.parent)edit(undefined);
    if(!save||busy||!name.trim()||(name.trim()===n.name&&parent===n.parent))return;
    const error=await save({...n,parent:parent===n.parent?physical.get(n.id)!.parent:parent,name:name.trim(),operation:parent===n.parent?"rename":"move"});
    fail(error||"");
    if(!error){edit(undefined);select("");}
    if(!error&&parent!==n.parent)moved();
  }
  function card(n:Segment):React.ReactNode{
    const total=totals?.(n.id);
    const placeholder=loading?"…":broken?"—":null;
    const child=children.get(n.id)??[];
    const showItems=selected?.id===n.id&&articles.size>0;
    const closed=collapsed.includes(n.id);
    const merge=drag&&drag.id!==n.id&&drag.level===n.level;
    const accepts=grip?grip!==n.id:merge||drag&&drag.parent!==n.id&&((drag.level==="category"&&n.level==="family")||(drag.level==="sub"&&n.level==="category"));
    return <li key={n.id} data-node={n.id}>
      <motion.div layout={!free&&!compact} layoutId={free||compact?undefined:n.id} data-branch={n.id} transition={{duration:.26}} className="branch-card" data-level={n.level} data-pinned={pair.includes(n.id)}
        style={{"--tint":colors.inherited.get(n.id)} as CSSProperties}
        data-target={!!accepts} data-over={over===n.id} data-current={selected?.id===n.id}
        onDragOver={e=>{
          if(itemDrag.current){
            e.stopPropagation();e.preventDefault();
            const valid=n.id!==itemDrag.current.source&&!n.archived;
            e.dataTransfer.dropEffect=valid?"move":"none";
            highlight(valid?n.id:"");return;
          }
          if(drag||grip)e.stopPropagation();if(accepts){e.preventDefault();highlight(n.id);}}}
        onDragLeave={()=>highlight("")}
        onDrop={e=>{
          if(itemDrag.current){
            e.stopPropagation();e.preventDefault();
            reviewMove(itemDrag.current,n);itemDrag.current=null;highlight("");return;
          }
          if(free)return;
          if(grip){e.preventDefault();e.stopPropagation();place(grip,n.id);return;}
          if(!drag)return;e.stopPropagation();e.preventDefault();highlight("");grab(undefined);
          if(accepts)propose(drag,n);
        }}>
        {editing?.id===n.id?<form className="branch-edit" onSubmit={async e=>{
          e.preventDefault();await change(n,label);
        }}>
          <input name="branch-name" autoFocus aria-label={t("spRename")} maxLength={200} required value={label} onChange={e=>type(e.target.value)}/>
          <button disabled={busy||!label.trim()} title={t("saveEntry")}><Check size={16}/></button>
          <button type="button" onClick={()=>edit(undefined)} aria-label={t("cancel")}><X size={16}/></button>
          {n.level==="family"&&nodes.some(x=>x.parent===n.id&&!x.archived)&&<button type="button" disabled={busy} onClick={()=>confirm({from:n,split:true})}>{t("splitRoot")}</button>}
          {n.level!=="family"&&<button type="button" disabled={busy||!label.trim()} onClick={()=>promote(n)}>{t(n.treeParent?"raiseOne":n.level==="sub"?"raiseSub":"raiseCategory")}</button>}
          {simplified&&direct.has(n.id)&&<button type="button" disabled={busy} onClick={()=>promote(index.get(direct.get(n.id)!)!,true)}>{t("attachDirect")}</button>}
          {n.level==="sub"&&<button type="button" disabled={busy} onClick={()=>promote(n,true)}>{t("absorbNode")}</button>}
        </form>:<>
        <button type="button" disabled={busy} title={[n.name,...(n.sources??[])].join(" · ")}
          draggable={!free&&!!save&&!busy}
          onDragStart={e=>{cancel();e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",n.id);grab(n);}}
          onDragEnd={()=>{grab(undefined);highlight("");}}
          onClick={e=>{
            cancel();
            const open=()=>{fold(old=>old.filter(id=>id!==n.id));select(n.id);more(12);search("");if(n.level!=="sub")visit(n);};
            if(!save||!e.detail)open();else timer.current=setTimeout(open,260);
          }}
          onDoubleClick={()=>{cancel();if(save)begin(n);}}>
          {compact?<strong>{n.name}</strong>:<>
          <small>{t(n.level==="family"?"familyLevel":n.level==="category"?"categoryLevel":"subLevel")}</small>
          <strong>{n.name}</strong>{!!n.sources?.length&&<small>{n.sources.join(" · ")}</small>}
          <small>{loading?"…":broken?"—":itemCount(n)} {t("item")} · {loading?"…":broken?"—":stats.get(n.id)??0} {t("orderLines")}</small>
          </>}
        </button>
        <button type="button" className="branch-grip" title={t(free?"treeFreeHint":"treeGrip")} aria-label={t(free?"treeFreeHint":"treeGrip")+" "+n.name}
            aria-pressed={free?undefined:pair.includes(n.id)} draggable={!free&&!busy}
            onDragStart={e=>{cancel();e.stopPropagation();e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",n.id);hold(n.id);}}
            onDragEnd={()=>{hold("");highlight("");}}
            onClick={()=>{if(free)return;if(pair.includes(n.id))compare(pair.filter(id=>id!==n.id));else if(pinned.length)place(n.id,pinned[0].id);else compare([n.id]);}}>
            {free?<Move size={16}/>:<GripVertical size={18}/>}
          </button>
        {!loading&&!broken&&!itemCount(n)&&!!stats.get(n.id)&&<div className="branch-actions">
          <button type="button" className="nodrag nopan" disabled={busy} title={t("analyseLines")}
            aria-label={t("analyseLines")+" "+n.name} onClick={e=>{e.stopPropagation();cancel();void openWindow(()=>analyse(n));}}>
            <ChartNoAxesCombined size={19}/>
          </button>
        </div>}
        <div className="branch-actions branch-tools">
          <label className="tree-color" title={t("treeColor")}>
            <input name={"branch-color-"+n.id} type="color" aria-label={t("treeColor")+" "+n.name} value={colors.inherited.get(n.id)??({family:"#f58540",category:"#38b3a5",sub:"#829ce8"})[n.level]}
              onChange={e=>{if(!colors.assign(n.id,e.target.value))fail("treeStorage");}}/>
          </label>
          {colors.direct.has(n.id)&&<button type="button" title={t("treeResetColor")} aria-label={t("treeResetColor")} onClick={()=>{if(!colors.assign(n.id))fail("treeStorage");}}><Undo2 size={13}/></button>}
        </div>
        {save&&<div className="branch-actions">
          <button type="button" disabled={busy} title={t("spRename")} aria-label={t("spRename")+" "+n.name} onClick={()=>begin(n)}><Pencil size={14}/></button>
          {<button type="button" disabled={busy} title={t(n.level==="family"?"newCategory":"newSub")} onClick={()=>startCreate(n)}><Plus size={15}/></button>}
          <button type="button" disabled={busy} title={t("archiveEntry")} onClick={()=>{fail("");send("");confirm({from:n,archive:true});}}><Archive size={14}/></button>
        </div>}
        </>}
        {total&&editing?.id!==n.id&&<span className="compact-values">
          <span title={t("linkedItems")}>{placeholder??itemCount(n).toLocaleString(i18n.language)}</span>
          <span title={t("orderLines")}>{placeholder??(stats.get(n.id)??0).toLocaleString(i18n.language)}</span>
          <span title={total.warning?t(total.warning):t("abcSpend")}>{placeholder??total.amounts.map(([iso,value])=>
            <span key={iso}>{total.warning?"* ":""}{money(value,iso)}</span>)}</span>
        </span>}
        {(!!child.length||showItems)&&<button type="button" className="branch-fold" aria-expanded={!closed} title={t(closed?"unfoldOne":"foldOne")} aria-label={t(closed?"unfoldOne":"foldOne")+" "+n.name}
          onClick={()=>fold(closed?collapsed.filter(k=>k!==n.id):[...collapsed,n.id])}>
          {closed?<ChevronRight size={23}/>:<ChevronDown size={23}/>}</button>}
      </motion.div>
      {!closed&&showItems&&<ul>
        <li><input name="branch-search" placeholder={t("search")} aria-label={t("search")} value={query} onChange={e=>{search(e.target.value);more(12);}}/></li>
        {save&&selectedItems.length>0&&<li className="item-batch nodrag nopan">
          <button type="button" disabled={busy} onClick={()=>reviewMove({items:selectedItems,source:articleLeaf!})}>{t("moveArticles")} · {selectedItems.length}</button>
          <button type="button" aria-label={t("cancel")} onClick={()=>pickItems([])}><X size={15}/></button>
        </li>}
        {visibleItems.slice(0,limit).map(r=><li key={r.id}>
          <div className="branch-card nodrag nopan" data-level="item" data-picked={picked.includes(r.id)}
            draggable={!!save&&!busy&&!!r.revision&&!itemEdit}
            title={save?t("dragArticles"):undefined}
            onDragStart={e=>{
              if(!save||busy||!articleLeaf||!r.revision||itemEdit){e.preventDefault();return;}
              e.stopPropagation();cancel();
              const items=picked.includes(r.id)?selectedItems:[r];
              itemDrag.current={items,source:articleLeaf};
              e.dataTransfer.effectAllowed="move";
              e.dataTransfer.setData("application/x-peran-items",String(items.length));
            }}
            onDragEnd={()=>{itemDrag.current=null;highlight("");}}>
            {itemEdit===r.id?<form className="branch-edit" onSubmit={async e=>{
              e.preventDefault();
              if(!save||busy||!r.revision)return;
              const target=String(new FormData(e.currentTarget).get("item-destination")||"");
              const err=await save({operation:"renameItem",id:r.id,name:label,revision:r.revision,...(target?{target}:{})});
              if(err)fail(err);else{rename("");fail("");}
            }}>
              <select name="item-destination" aria-label={t("classificationNode")} style={{width:"100%",minWidth:0}} defaultValue="">
                <option value="">{t("keepClassification")}</option>
                {destinations(catalog).filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input name="branch-item-name" autoFocus required maxLength={200} aria-label={r.external_code??r.code} value={label} onChange={e=>type(e.target.value)}/>
              <button title={t("saveEntry")} disabled={busy||!label.trim()}><Check size={16}/></button>
              <button type="button" title={t("cancel")} onClick={()=>rename("")}><X size={15}/></button>
            </form>:<>
            <button type="button" title={(r.external_code??r.code)+" · "+r.name} onClick={()=>void openWindow(()=>jump({kind:"item",code:r.code}))}><strong>{r.external_code??r.code}</strong><small>{r.name}</small></button>
            {save&&r.revision&&<input type="checkbox" className="item-check" name={"pick-"+r.id} aria-label={(r.external_code??r.code)+" · "+r.name}
              disabled={busy} checked={picked.includes(r.id)} onChange={e=>pickItems(e.target.checked?[...picked,r.id]:picked.filter(id=>id!==r.id))}/>}
            {save&&r.revision&&<button title={t("editEntry")} disabled={busy} onClick={()=>{edit(undefined);rename(r.id);type(r.name);}}><Pencil size={14}/></button>}
            <button title={t("item")} onClick={()=>void openWindow(()=>jump({kind:"item",code:r.code}))}><ArrowUpRight size={15}/></button></>}
          </div></li>)}
        {visibleItems.length>limit&&<li><button onClick={()=>more(limit+24)}>+ 24</button></li>}
      </ul>}
      {!free&&!closed&&child.length>0&&<ul>{child.map(card)}</ul>}
    </li>;
  }
  const promptOpen=!!itemMove||!!pending||!!undoing||adding!==undefined;
  useLayoutEffect(()=>{
    if(!promptOpen)return;
    const panel=board.current?.querySelector<HTMLElement>(".branch-confirm");
    panel?.scrollIntoView({block:"nearest"});
    if(panel&&!panel.contains(document.activeElement)){
      panel.tabIndex=-1;
      panel.focus({preventScroll:true});
    }
  },[promptOpen]);
  return <MotionConfig reducedMotion="user"><LayoutGroup id={group}><div ref={board} className="branch-board">
    {big&&summaryNodes.map(summaryNode=>{
      const summary=nodes.filter(n=>available.has(n.id)&&(!summaryNode||n===summaryNode||
        descends(n,summaryNode.id,index)));
      const scope=summaryNode?[summaryNode]:roots;
      return <div key={summaryNode?.id??"all"} className="branch-summary">
      <strong>{summaryNode?.name??t("familyHome")} · {erp||t("everyErp")}</strong>
      {!comparing&&summaryNode&&<button type="button" onClick={()=>{select("");moved();}}>{t("fullTree")}</button>}
      {(["family","category","sub"] as const).map(level=><span key={level} data-key={level}>{t(level==="family"?"families":level==="category"?"categories23":"treeSubs")} <b>{summary.filter(n=>n.level===level).length}</b></span>)}
      <span data-key="item">{t("linkedItems")} <b>{loading?"…":broken?"—":scope.reduce((s,n)=>s+itemCount(n),0)}</b></span>
      <span>{t("orderLines")} <b>{loading?"…":broken?"—":scope.reduce((s,n)=>s+(stats.get(n.id)??0),0)}</b></span>
      <FamilySpend key={JSON.stringify([summaryNode?.id,erp,plant,period])} nodes={nodes} node={summaryNode} treeSource={erp}/>
      {!!colors.direct.size&&!comparing&&<small>{t("customLegend")}</small>}
    </div>;})}
    {family&&people&&!pending&&!undoing&&adding===undefined&&<div className="branch-buyers">
      <strong>{selected?.name} · {t("buyerScopes")}</strong>
      {people.people.filter(m=>m.assigned||m.inherited).map(m=><button key={m.id} disabled={!people.admin||savingBuyer||!m.assigned} onClick={()=>toggleBuyer(m.id)}>
        {m.email} {m.inherited&&t("wholeCompany")} {people.admin&&m.assigned&&<Minus size={14}/>}
      </button>)}
      {people.admin&&<label><Plus size={16}/><select name="branch-buyer" disabled={savingBuyer} aria-label={t("buyerScopes")} value="" onChange={e=>{if(e.target.value)void toggleBuyer(e.target.value);}}>
        <option value="">{t("addBuyer")}</option>
        {people.people.filter(m=>!m.assigned&&!m.inherited).map(m=><option key={m.id} value={m.id}>{m.email}</option>)}
      </select></label>}
    </div>}
    <div className="branch-stage" data-theater={theater} style={{position:"relative"}}>
    <div className="branch-zoom" inert={promptOpen}>
      {save&&<button className="new-root" aria-label={t("newFamily")} title={t("newFamily")} disabled={busy||working||!!pending||!!undoing} onClick={()=>startCreate(null)}><Plus size={16}/><span>{t("familyLevel")}</span></button>}
      {save&&people?.token&&<button title={t("undoTree")} aria-label={t("undoTree")} disabled={busy||working||!!pending||adding!==undefined} onClick={()=>undo(people.token??"")}><Undo2 size={16}/></button>}
      <button onClick={()=>magnify(-.15)} aria-label="−"><Minus size={14}/></button>
      <button onClick={()=>magnify(0)}>{Math.round(zoom*100)} %</button>
      <button onClick={()=>magnify(.15)} aria-label="+"><Plus size={14}/></button>
      {!!direct.size&&<button title={t(simplified?"allLevels":"compactLevels")} aria-label={t(simplified?"allLevels":"compactLevels")} aria-pressed={simplified} onClick={()=>{simplify(!simplified);compare([]);select("");}}><Layers size={16}/></button>}
      <button title={t("foldBranches")} aria-label={t("foldBranches")} onClick={()=>fold(nodes.filter(n=>children.has(n.id)||n.level==="sub"&&selected?.id===n.id).map(n=>n.id))}><ChevronsDownUp size={16}/></button>
      <button title={t("openBranches")} aria-label={t("openBranches")} onClick={()=>fold([])}><ChevronsUpDown size={16}/></button>
      <button className="free-toggle" aria-label={t("treeFree")} disabled={busy||working||!!pending} aria-pressed={free} title={t("treeFreeHint")} onClick={()=>toggleFree()}><Move size={16}/><span>{t("treeFree")}</span></button>
      {free&&<button className="branch-reset" title={t("treeRealign")} aria-label={t("treeRealign")} disabled={busy||working} onClick={()=>realign(v=>v+1)}><RotateCcw size={16}/></button>}
      {!free&&<><label className="branch-choice" title={t("treeLayout")}><Network size={16}/><select name="tree-layout" aria-label={t("treeLayout")} title={t("treeLayout")} value={layout} onChange={e=>{arrange(e.target.value);canvas.current?.scrollTo(0,0);}}>
        <option value="side">{t("treeSide")}</option><option value="down">{t("treeDown")}</option><option value="list">{t("treeList")}</option><option value="compact">{t("treeCompact")}</option>
      </select></label>
      <label className="branch-choice" title={t("treeSort")}><ArrowDownWideNarrow size={16}/><select name="tree-sort" aria-label={t("treeSort")} title={t("treeSort")} value={sort} onChange={e=>{orderBy(e.target.value);canvas.current?.scrollTo(0,0);}}>
        <option value="default">{t("treeDefault")}</option><option value="name">{t("treeAZ")}</option>
        <option value="items">{t("treeItems")}</option><option value="lines">{t("treeLines")}</option>
      </select></label></>}
      <label className="branch-choice" title={erp||t("everyErp")}><Database size={16}/><select name="tree-erp" aria-label="ERP" value={erp} onChange={e=>{filter(e.target.value);select("");moved();}}>
        <option value="">{t("everyErp")}</option>{sources.map(s=><option key={s}>{s}</option>)}
      </select></label>
      {!!pair.length&&<button className="pair-close" aria-label={t(comparing?"fullTree":"pickPair")} title={t(comparing?"fullTree":"pickPair")} onClick={()=>{compare([]);fail("");canvas.current?.scrollTo(0,0);}}>{t(comparing?"fullTree":"pickPair")} <X size={14}/></button>}
      <span className="tree-help" tabIndex={0} title={t("treeZoom")+" "+(free?t("treeFreeHint"):save?t("treeGesture"):"")} aria-label={t("treeZoom")+" "+(free?t("treeFreeHint"):save?t("treeGesture"):"")}>?</span>
      {broken&&<small role="alert">{t("orgUnavailable")}</small>}
      {!promptOpen&&issue&&<span role="alert">{t(issue)}</span>}
    </div>

    <div className="branch-canvas" data-layout={free?"free":layout} inert={working||promptOpen} ref={canvas} title={t(compact?"compactScroll":"treeZoom")}
      onPointerDown={e=>{
        if(free||compact||e.button!==0||(e.target as Element).closest("button,input,select,label,[data-level=item]")||e.ctrlKey||e.metaKey)return;
        const el=e.currentTarget;
        pan.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};
        el.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        const p=pan.current;if(!p||!e.currentTarget.hasPointerCapture(e.pointerId))return;
        e.currentTarget.scrollTo(p.left+p.x-e.clientX,p.top+p.y-e.clientY);
      }}
      onLostPointerCapture={()=>{pan.current=undefined;}}
      onClickCapture={e=>{
        if(!e.ctrlKey&&!e.metaKey)return;
        e.preventDefault();e.stopPropagation();cancel();
        magnify(e.shiftKey?-.2:.2,e.clientX,e.clientY);
      }}
      onDoubleClickCapture={e=>{if(e.ctrlKey||e.metaKey)e.stopPropagation();}}>
        {free?<FlowBoard reset={resetLayout} writable={!!save&&!busy} drop={propose} scaled={scale} nodes={visibleBranches} positions={positions} hierarchy={nodes} render={card} zoom={zoom}/>:
          <ul style={{zoom}} className={comparing?"branch-pair":undefined}>
            {compact&&<li className="compact-head"><strong>{period??t("allPeriods")}</strong>
              <span className="compact-values"><span>{t("item")}</span><span>{t("compactLines")}</span><span>{t("abcSpend")}</span></span>
            </li>}
            {(comparing?pinned:roots).map(card)}
          </ul>}
    </div>
      <div className="branch-footer" inert={promptOpen}>
    <details className="branch-shared">
      <summary>{t("overlaps")} · {selected?.name??t("familyHome")}</summary>
      <select name="tree-shared" aria-label={t("overlaps")} value={kind} onChange={e=>pick(e.target.value)}>
        <option value="supplier">{t("supplier")}</option><option value="item">{t("item")}</option><option value="document">{t("specLinks")}</option>
      </select>
      {!plant&&<div className="branch-sites"><button aria-pressed={!subset.length} onClick={()=>choose([])}>{t("allPlants")}</button>
        {plants?.map(p=><button key={p.id} title={p.name} aria-pressed={subset.includes(p.id)}
          onClick={()=>choose(subset.includes(p.id)?subset.filter(id=>id!==p.id):[...subset,p.id])}>{p.code}</button>)}
      </div>}
      <small>{t("sharedHelp")}</small>
      {!loading&&!common.length&&<p>{t("noOverlap")}</p>}
      {common.map(({row,sites,erp})=><button key={row.id} disabled={row.kind==="document"} onClick={()=>void openWindow(()=>jump({kind:row.kind==="item"?"item":"supplier",code:row.code}))}>
        <strong>{row.external_code??row.code} · {row.name}</strong><small>{[...sites].join(", ")} · {[...erp].join(", ")}</small>
      </button>)}
    </details>
      {theater&&!big&&<button type="button" className="branch-reduce" title={t("shrinkTree")} aria-label={t("shrinkTree")} onClick={()=>widen(false)}><PanelBottom size={19}/></button>}
      <motion.button type="button" disabled={!!pending||!!undoing||adding!==undefined} className="branch-expand"
        title={t(sizeAction)} aria-label={t(sizeAction)} onClick={resizeTree}
        whileHover="hover" whileTap="tap" initial="idle" animate="idle">
        <motion.span key={sizeAction} initial={{opacity:.45,scale:.76}} variants={{idle:{scale:1,opacity:1},hover:{scale:1.2,opacity:1},tap:{scale:.78,opacity:1}}} transition={{type:"spring",stiffness:440,damping:20}}>
          {big?<Minimize size={19}/>:theater?<Maximize size={19}/>:<RectangleHorizontal size={19}/>}
        </motion.span>
      </motion.button>
      </div>
      <AnimatePresence>
      {(working||savingBuyer||loading)&&<motion.div key="status" role="status" className="branch-progress" {...reveal}>
        <LoaderCircle className="tree-spinner" size={17}/>{t(working||savingBuyer?"branchSaving":"branchLoading")}
      </motion.div>}
      {promptOpen&&!pending?.to&&<motion.div key="prompt" className="branch-shade"
        initial={{opacity:.2}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}} transition={{duration:.17}}
        onKeyDown={e=>{
          if(e.key!=="Escape")return;
          e.preventDefault();e.stopPropagation();
          if(!working){reviewItems(undefined);confirm(undefined);undo("");add(undefined);send("");fail("");}
        }}>
        {itemMove&&<motion.div key="move-items" {...reveal} className="branch-confirm" role="dialog" aria-label={t("moveArticles")}>
          <strong>{t("moveArticles")} · {itemMove.items.length}</strong>
          <small>{itemMove.items.slice(0,4).map(r=>r.external_code??r.code).join(" · ")}{itemMove.items.length>4?" …":""}</small>
          <small>{index.get(itemMove.source)?.name} → {itemMove.target?.name??"…"}</small>
          <select name="item-move-target" aria-label={t("classificationNode")} disabled={working}
            value={itemMove.target?.id??""} onChange={e=>reviewMove(itemMove,index.get(e.target.value))}>
            <option value="">{t("spChoose")}</option>
            {itemTargets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <small>{t("moveArticleHelp")}</small>
          {issue&&<small role="alert">{t(issue)}</small>}
          <button className="primary" disabled={working||busy||!itemTargets.some(p=>p.id===itemMove.target?.id)}
            onClick={()=>itemMove.target&&perform({operation:"moveItems",target:itemMove.target.id,targetRevision:itemMove.target.revision,
              items:itemMove.items.map(r=>({id:r.id,revision:r.revision!}))})}>
            {working&&<LoaderCircle className="tree-spinner" size={16}/>}{t("moveArticles")}
          </button>
          <button disabled={working} onClick={()=>{reviewItems(undefined);fail("");}}>{t("cancel")}</button>
        </motion.div>}
        {adding!==undefined&&<motion.form key="add" {...reveal} className="branch-confirm" onSubmit={e=>{
          e.preventDefault();
          if(adding)fold(old=>old.filter(id=>id!==adding.id));
          void perform({operation:"create",level:!adding?"family":adding.level==="family"?"category":"sub",parent:adding?.level==="sub"?physical.get(adding.id)!.parent:adding?.id??null,...(adding?.level==="sub"?{nestUnder:adding.id}:{}),name:newName});
        }}>
          <strong>{adding?.name} {t(!adding?"newFamily":adding.level==="family"?"newCategory":"newSub")}</strong>
          <input name="new-branch" autoFocus aria-label={t("spRename")} required maxLength={200} value={newName} onChange={e=>write(e.target.value)}/>
          <button disabled={busy||working||!newName.trim()} className="primary">{t("saveEntry")}</button>
          {issue&&<small role="alert">{t(issue)}</small>}
          <button type="button" disabled={working} onClick={()=>add(undefined)}>{t("cancel")}</button>
        </motion.form>}
        {undoing&&<motion.div key="undo" {...reveal} className="branch-confirm">
          <strong>{t("undoHelp")}</strong>
          {issue&&<small role="alert">{t(issue)}</small>}
          <button className="primary" disabled={busy||working} onClick={()=>perform({operation:"undo",token:undoing})}>{t("undoTree")}</button>
          <button disabled={working} onClick={()=>undo("")}>{t("cancel")}</button>
        </motion.div>}
        {pending&&!pending.to&&<motion.div key="confirm" {...reveal} className="branch-confirm" role="group">
          <strong>{pending.root?t(promotionKey)+" · "+pending.root:pending.from.name+" · "+t(pending.archive?"archiveEntry":"splitRoot")}</strong>
          {pending.archive&&links.length>0&&<small role="status">
            {links.map(([key,count])=>t(key)+" · "+count).join("  /  ")}
          </small>}
          {pending.archive&&<select name="archive-destination" value={destination} aria-label={t("archiveDestination")} onChange={e=>{send(e.target.value);if(issue!=="treeTarget")fail("");}}>
            <option value="" disabled={needsTransfer}>{t(needsTransfer?"archiveDestination":"emptyArchive")}</option>
            {targets.map(n=><option key={n.id} value={n.id}>{[index.get(index.get(n.parent??"")?.parent??"")?.name,index.get(n.parent??"")?.name,n.name].filter(Boolean).join(" › ")}</option>)}
          </select>}
          {pending.split&&<small>{splitChildren.map(n=>n.name).join(" · ")}</small>}
          {pending.root&&<div className="promotion-plan">
            <strong>{pending.from.name} → {pending.root}</strong>
            <small>{t(pending.absorb?"absorbHelp":"raiseDirect")}</small>
            <small>{pending.from.items} {t("item")} · {pending.from.lines??0} {t("orderLines")}</small>
          </div>}
          {pending.archive&&needsTransfer&&!targets.length&&<small role="alert">{t("archiveNoTarget")}</small>}
          {pending.archive&&links.some(([key])=>key==="archiveMappings"||key==="archiveRules")&&<small>{t("archiveImports")}</small>}
          {!pending.root&&(!pending.archive||destination)&&<small>{t(pending.split?"splitHelp":pending.from.level==="sub"?"mergeSub":"mergeBranch")}</small>}
          {issue&&!(pending.archive&&issue==="treeTarget"&&destination)&&<small role="alert">{t(issue)}</small>}
          <button disabled={busy||working||invalidPlan||!!(pending.archive&&!destination&&needsTransfer)} className="primary" aria-busy={working} onClick={apply}>
            {working&&<LoaderCircle className="tree-spinner" size={16}/>}{t(pending.archive?destination?"archiveTransfer":"archiveEntry":pending.split?"splitRoot":promotionKey)}
          </button>
          <button disabled={busy||working} onClick={()=>{confirm(undefined);send("");fail("");}}>{t("cancel")}</button>
        </motion.div>}
      </motion.div>}
      {pending?.to&&<motion.div key="merge" className="branch-shade" initial={{opacity:.2}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}} transition={{duration:.17}}>
        <motion.div role="alertdialog" aria-labelledby={group+"merge"} aria-describedby={group+"impact"} className="branch-confirm"
          initial={{scale:.9,y:16}} animate={{scale:1,y:0}} exit={{opacity:0,scale:.96,y:8,transition:{duration:.13}}} transition={{type:"spring",stiffness:390,damping:26}}
          onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();if(!working){confirm(undefined);fail("");}}}}>
          <strong id={group+"merge"}>{t(pending.action==="move"||pending.action==="nest"?"attachAsk":pending.action==="choose"?"chooseDrop":"mergeAsk")}</strong>
          <small id={group+"impact"}><b>{pending.from.name} → {pending.to.name}</b><br/>{pending.action==="choose"?null:t(pending.action==="move"||pending.action==="nest"?"attachHelp":pending.from.level==="sub"?"mergeSub":"mergeBranch")}</small>
          {pending.action==="choose"&&<>
            <button onClick={()=>confirm({...pending,action:"nest"})}>{t("attachNow")}</button>
            <button onClick={()=>confirm({...pending,action:"merge"})}>{t("mergeNow")}</button>
          </>}
          {issue&&<small role="alert">{t(issue)}</small>}
          <button autoFocus disabled={working} onClick={()=>{confirm(undefined);fail("");}}>{t("cancel")}</button>
          <button hidden={pending.action==="choose"} className="primary" disabled={busy||working||pending.action==="choose"} aria-busy={working} onClick={apply}>
            {working&&<LoaderCircle className="tree-spinner" size={16}/>}{t(pending.action==="move"||pending.action==="nest"?"attachNow":"mergeNow")}
          </button>
        </motion.div>
      </motion.div>}
      </AnimatePresence>
    </div>
    {selected&&<div className="branch-caption">
      <strong>{selected.name}</strong>
      {selected.level==="sub"&&!!selected.items&&<button type="button" disabled={busy}
        onClick={()=>void openWindow(()=>visit(selected))}>{t("linkedItems")} ↗</button>}
      {!!stats.get(selected.id)&&<button type="button" disabled={busy}
        onClick={()=>void openWindow(()=>analyse(selected))}>{t("analyseLines")} ↗</button>}
      <button onClick={()=>{select("");moved();}} aria-label={t("cancel")}><X size={15}/></button>
    </div>}

  </div></LayoutGroup></MotionConfig>;
}
