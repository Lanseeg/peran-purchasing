import {useContext} from "react";
import {DeskTools} from "./DeskTools";
import type {Footprint} from "../db/footprint";
import {motion,MotionConfig,LayoutGroup} from "framer-motion";
import {useId,useEffect,useLayoutEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {Archive,Undo2,LoaderCircle,Minus,Plus,Check,X,Maximize2,Minimize2,Pencil,ArrowUpRight} from "lucide-react";
import type {Segment} from "../db/segments";
import type {Classify} from "./Segmentation";

type Props={archiveRequest?:Segment;clearRequest:()=>void;nodes:Segment[];active?:string;busy:boolean;save?:Classify;visit:(n:Segment)=>void;moved:()=>void};
export function FamilyTree({archiveRequest,clearRequest,nodes,active,busy,save,visit,moved}:Props){
  const group=useId();
  const {t}=useTranslation();
  const {organization,expectedUser,period,plant,plants,jump}=useContext(DeskTools);
  const [layout,arrange]=useState("side");
  const [sort,orderBy]=useState("default");
  const [big,expand]=useState(false);
  const [editing,edit]=useState<Segment>();
  const [label,type]=useState("");
  const [pending,confirm]=useState<{from:Segment;archive?:boolean;split?:boolean;to?:Segment;root?:string}>();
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
  const body=JSON.stringify({organization,expectedUser,action:"cardMetrics",section:"footprint",year:period,plant});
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
  const index=new Map(nodes.map(n=>[n.id,n]));
  const selected=index.get(detail||active||"");
  const sources=[...new Set(rows.map(r=>r.source).filter(Boolean))].sort();
  const erp=sources.includes(source)?source:"";
  const stats=new Map<string,number>();
  const shared=new Map<string,{row:Footprint;sites:Set<string>;erp:Set<string>}>();
  const articles=new Map<string,Footprint>();
  for(const r of rows){
    if(erp&&r.source!==erp)continue;
    let node=index.get(r.leaf),inside=!selected;
    while(node){
      if(node.id===selected?.id)inside=true;
      if(r.kind==="branch")stats.set(node.id,(stats.get(node.id)??0)+r.lines);
      node=node.parent?index.get(node.parent):undefined;
    }
    if(!inside)continue;
    if(r.kind==="item"&&r.leaf===selected?.id&&(r.site||(!plant&&!erp)))articles.set(r.id,r);
    if(!r.site||r.kind!==kind||(!plant&&subset.length&&!subset.includes(r.site)))continue;
    const entry=shared.get(r.id)??{row:r,sites:new Set<string>(),erp:new Set<string>()};
    entry.sites.add(r.location??r.site);
    entry.erp.add(r.source);shared.set(r.id,entry);
  }
  const common=[...shared.values()].filter(x=>x.sites.size>1||x.erp.size>1);
  function begin(n:Segment){rename('');edit(n);type(n.name);fail("");}
  function apply(){
    if(!pending)return;
    const {from}=pending;
    const to=pending.to??(pending.archive?targets.find(n=>n.id===destination):undefined);
    if(pending.archive&&destination&&!to){fail("segmentConflict");return;}
    return perform(to?{...from,operation:"merge",target:to.id,targetRevision:to.revision}
      :pending.split?{...from,operation:"split",children:splitChildren.map(n=>n.id+":"+n.revision)}
      :pending.archive?{...from,operation:"archive"}:{...from,operation:"promote",name:pending.root??from.name});
  }
  const [zoom,scale]=useState(1);
  const canvas=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!detail)return;
    const el=canvas.current;
    const card=el?.querySelector('[data-current="true"]');
    if(!el||!card)return;
    const rect=el.getBoundingClientRect(),box=card.getBoundingClientRect();
    const leaf=index.get(detail)?.level==="sub";
    el.scrollBy({left:box.left-rect.left-16,top:leaf?box.top-rect.top-16:0,behavior:"smooth"});
  },[detail,active]);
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
  const visibleItems=[...articles.values()].filter(r=>(r.code+" "+r.name).toLowerCase().includes(query.toLowerCase()));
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
    if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(!e.deltaY)return;
      e.preventDefault();
      magnify(e.deltaY<0?.12:-.12,e.clientX,e.clientY);
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[zoom]);
  useEffect(()=>{
    if(archiveRequest){undo("");add(undefined);confirm({from:archiveRequest,archive:true});send("");clearRequest();board.current?.scrollIntoView({block:"start"});}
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
  const targets=nodes.filter(n=>n.level===pending?.from.level&&n.id!==pending.from.id&&!n.archived&&
    (!n.parent||!index.get(n.parent)?.archived&&!index.get(index.get(n.parent)?.parent??"")?.archived));
  function startCreate(n:Segment|null){add(n);write("");fail("");}
  async function perform(change:Parameters<Classify>[0]){
    if(!save||busy||working)return;
    spin(true);fail("");
    try{
      const err=await save(change);
      if(err){fail(err);undo("");return;}
      confirm(undefined);undo("");edit(undefined);select("");add(undefined);send("");moved();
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
  if(sort!=="default"){
    const byName=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
    const count=(n:Segment)=>sort==="items"?n.items:sort==="lines"?(stats.get(n.id)??0):0;
    for(const siblings of children.values())siblings.sort((a,b)=>count(b)-count(a)||byName.compare(a.name,b.name));
  }
  async function change(n:Segment,name:string,parent=n.parent){
    if(name.trim()===n.name&&parent===n.parent)edit(undefined);
    if(!save||busy||!name.trim()||(name.trim()===n.name&&parent===n.parent))return;
    const error=await save({...n,parent,name:name.trim(),operation:parent===n.parent?"rename":"move"});
    fail(error||"");
    if(!error){edit(undefined);select("");}
    if(!error&&parent!==n.parent)moved();
  }
  function card(n:Segment):React.ReactNode{
    const child=children.get(n.id)??[];
    const closed=collapsed.includes(n.id);
    const merge=drag&&drag.id!==n.id&&drag.level===n.level;
    const accepts=merge||drag&&drag.parent!==n.id&&((drag.level==="category"&&n.level==="family")||(drag.level==="sub"&&n.level==="category"));
    return <li key={n.id}>
      <motion.div layout layoutId={n.id} transition={{duration:.26}} className="branch-card" data-level={n.level}
        data-target={!!accepts} data-over={over===n.id} data-current={selected?.id===n.id}
        onDragOver={e=>{if(drag)e.stopPropagation();if(accepts){e.preventDefault();highlight(n.id);}}}
        onDragLeave={()=>highlight("")}
        onDrop={e=>{
          if(!drag)return;e.stopPropagation();e.preventDefault();highlight("");grab(undefined);
          if(merge){confirm({from:drag,to:n});return;}
          if(drag&&accepts)void change(drag,drag.name,n.id);
        }}>
        {editing?.id===n.id?<form className="branch-edit" onSubmit={async e=>{
          e.preventDefault();await change(n,label);
        }}>
          <input autoFocus aria-label={t("spRename")} maxLength={200} required value={label} onChange={e=>type(e.target.value)}/>
          <button disabled={busy||!label.trim()} title={t("saveEntry")}><Check size={16}/></button>
          <button type="button" onClick={()=>edit(undefined)} aria-label={t("cancel")}><X size={16}/></button>
          {n.level==="family"&&nodes.some(x=>x.parent===n.id&&!x.archived)&&<button type="button" disabled={busy} onClick={()=>confirm({from:n,split:true})}>{t("splitRoot")}</button>}
          {n.level!=="family"&&<button type="button" disabled={busy||!label.trim()} onClick={()=>confirm({from:n,root:label})}>{t("makeRoot")}</button>}
        </form>:<>
        <button type="button" disabled={busy} title={[n.name,...(n.sources??[])].join(" · ")}
          draggable={!!save&&!busy}
          onDragStart={e=>{cancel();e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",n.id);grab(n);}}
          onDragEnd={()=>{grab(undefined);highlight("");}}
          onClick={e=>{
            cancel();
            const open=()=>{select(n.level==="sub"?n.id:"");more(12);search("");if(n.level!=="sub")visit(n);};
            if(!save||!e.detail)open();else timer.current=setTimeout(open,260);
          }}
          onDoubleClick={()=>{cancel();if(save)begin(n);}}>
          <small>{t(n.level==="family"?"familyLevel":n.level==="category"?"categoryLevel":"subLevel")}</small>
          <strong>{n.name}</strong>{!!n.sources?.length&&<small>{n.sources.join(" · ")}</small>}
          <small>{n.items} {t("item")} · {loading?"…":broken?"—":stats.get(n.id)??0} {t("orderLines")}</small>
        </button>
        {save&&<div className="branch-actions">
          <button type="button" disabled={busy} title={t("spRename")} aria-label={t("spRename")+" "+n.name} onClick={()=>begin(n)}><Pencil size={14}/></button>
          {n.level!=="sub"&&<button type="button" disabled={busy} title={t(n.level==="family"?"newCategory":"newSub")} onClick={()=>startCreate(n)}><Plus size={15}/></button>}
          <button type="button" disabled={busy} title={t("archiveEntry")} onClick={()=>{send("");confirm({from:n,archive:true});}}><Archive size={14}/></button>
        </div>}
        </>}
        {!!child.length&&<button type="button" aria-expanded={!closed} aria-label={n.name}
          onClick={()=>fold(closed?collapsed.filter(k=>k!==n.id):[...collapsed,n.id])}>
          {closed?"▸":"▾"}</button>}
      </motion.div>
      {selected?.id===n.id&&n.level==="sub"&&<ul>
        <li><input placeholder={t("search")} aria-label={t("search")} value={query} onChange={e=>{search(e.target.value);more(12);}}/></li>
        {visibleItems.slice(0,limit).map(r=><li key={r.id}>
          <div className="branch-card" data-level="item">
            {itemEdit===r.id?<form className="branch-edit" onSubmit={async e=>{
              e.preventDefault();
              if(!save||busy||!r.revision)return;
              const err=await save({operation:"renameItem",id:r.id,name:label,revision:r.revision});
              if(err)fail(err);else{rename("");fail("");}
            }}>
              <input autoFocus required maxLength={200} aria-label={r.code} value={label} onChange={e=>type(e.target.value)}/>
              <button title={t("saveEntry")} disabled={busy||!label.trim()}><Check size={16}/></button>
              <button type="button" title={t("cancel")} onClick={()=>rename("")}><X size={15}/></button>
            </form>:<>
            <button type="button" onClick={()=>jump({kind:"item",code:r.code})}><strong>{r.code}</strong><small>{r.name}</small></button>
            {save&&r.revision&&<button title={t("editEntry")} disabled={busy} onClick={()=>{edit(undefined);rename(r.id);type(r.name);}}><Pencil size={14}/></button>}
            <button title={t("item")} onClick={()=>jump({kind:"item",code:r.code})}><ArrowUpRight size={15}/></button></>}
          </div></li>)}
        {visibleItems.length>limit&&<li><button onClick={()=>more(limit+24)}>+ 24</button></li>}
      </ul>}
      {!closed&&child.length>0&&<ul>{child.map(card)}</ul>}
    </li>;
  }
  return <MotionConfig reducedMotion="user"><LayoutGroup id={group}><div ref={board} className="branch-board">
    <div className="branch-zoom" inert={!!pending?.to}>
      {save&&<button title={t("newFamily")} disabled={busy||working||!!pending||!!undoing} onClick={()=>startCreate(null)}><Plus size={16}/>{t("familyLevel")}</button>}
      {save&&people?.token&&<button title={t("undoTree")} aria-label={t("undoTree")} disabled={busy||working||!!pending||adding!==undefined} onClick={()=>undo(people.token??"")}><Undo2 size={16}/></button>}
      <button onClick={()=>magnify(-.15)} aria-label="−"><Minus size={14}/></button>
      <button onClick={()=>magnify(0)}>{Math.round(zoom*100)} %</button>
      <button onClick={()=>magnify(.15)} aria-label="+"><Plus size={14}/></button>
      <select aria-label={t("treeLayout")} title={t("treeLayout")} value={layout} onChange={e=>{arrange(e.target.value);canvas.current?.scrollTo(0,0);}}>
        <option value="side">{t("treeSide")}</option><option value="down">{t("treeDown")}</option><option value="list">{t("treeList")}</option>
      </select>
      <select aria-label={t("treeSort")} title={t("treeSort")} value={sort} onChange={e=>{orderBy(e.target.value);canvas.current?.scrollTo(0,0);}}>
        <option value="default">{t("treeDefault")}</option><option value="name">{t("treeAZ")}</option>
        <option value="items">{t("treeItems")}</option><option value="lines">{t("treeLines")}</option>
      </select>
      <select aria-label="ERP" value={erp} onChange={e=>{filter(e.target.value);select("");moved();}}>
        <option value="">{t("everyErp")}</option>{sources.map(s=><option key={s}>{s}</option>)}
      </select>
      <small>{t("treeZoom")} {save&&t("treeGesture")}</small>
      {broken&&<small role="alert">{t("orgUnavailable")}</small>}
      {issue&&<span role="alert">{t(issue)}</span>}
    </div>
    {adding!==undefined&&<form className="branch-confirm" onSubmit={e=>{
      e.preventDefault();
      if(adding)fold(old=>old.filter(id=>id!==adding.id));
      void perform({operation:"create",level:!adding?"family":adding.level==="family"?"category":"sub",parent:adding?.id??null,name:newName});
    }}>
      <strong>{adding?.name} {t(!adding?"newFamily":adding.level==="family"?"newCategory":"newSub")}</strong>
      <input autoFocus aria-label={t("spRename")} required maxLength={200} value={newName} onChange={e=>write(e.target.value)}/>
      <button disabled={busy||working||!newName.trim()} className="primary">{t("saveEntry")}</button>
      <button type="button" disabled={working} onClick={()=>add(undefined)}>{t("cancel")}</button>
    </form>}
    {undoing&&<div className="branch-confirm">
      <strong>{t("undoHelp")}</strong>
      <button className="primary" disabled={busy||working} onClick={()=>perform({operation:"undo",token:undoing})}>{t("undoTree")}</button>
      <button disabled={working} onClick={()=>undo("")}>{t("cancel")}</button>
    </div>}
    {pending&&!pending.to&&<div className="branch-confirm" role="group">
      <strong>{pending.from.name} {pending.archive?t("archiveEntry"):pending.split?t("splitRoot"):"→ "+pending.root}</strong>
      {pending.archive&&<select value={destination} aria-label={t("treeTarget")} onChange={e=>send(e.target.value)}>
        <option value="">{t("emptyArchive")}</option>
        {targets.map(n=><option key={n.id} value={n.id}>{[index.get(index.get(n.parent??"")?.parent??"")?.name,index.get(n.parent??"")?.name,n.name].filter(Boolean).join(" › ")}</option>)}
      </select>}
      {pending.split&&<small>{splitChildren.map(n=>n.name).join(" · ")}</small>}
      <small>{t(pending.split?"splitHelp":pending.archive&&!destination?"treeTarget":pending.archive?pending.from.level==="sub"?"mergeSub":"mergeBranch":"rootHelp")}</small>
      <button disabled={busy||working||!!(pending.archive&&!destination&&(pending.from.items||pending.from.lines||splitChildren.length))} className="primary" aria-busy={working} onClick={apply}>
        {working&&<LoaderCircle className="tree-spinner" size={16}/>}{t(pending.archive?"archiveEntry":pending.split?"splitRoot":"makeRoot")}
      </button>
      <button disabled={busy||working} onClick={()=>{confirm(undefined);send("");fail("");}}>{t("cancel")}</button>
    </div>}
    {family&&people&&!pending&&!undoing&&adding===undefined&&<div className="branch-buyers">
      <strong>{selected?.name} · {t("buyerScopes")}</strong>
      {people.people.filter(m=>m.assigned||m.inherited).map(m=><button key={m.id} disabled={!people.admin||savingBuyer||!m.assigned} onClick={()=>toggleBuyer(m.id)}>
        {m.email} {m.inherited&&t("wholeCompany")} {people.admin&&m.assigned&&<Minus size={14}/>}
      </button>)}
      {people.admin&&<label><Plus size={16}/><select disabled={savingBuyer} aria-label={t("buyerScopes")} value="" onChange={e=>{if(e.target.value)void toggleBuyer(e.target.value);}}>
        <option value="">{t("addBuyer")}</option>
        {people.people.filter(m=>!m.assigned&&!m.inherited).map(m=><option key={m.id} value={m.id}>{m.email}</option>)}
      </select></label>}
    </div>}
    <div className="branch-stage" style={{position:"relative"}}>
    <motion.div animate={{height:big?"100%":"32vh"}} initial={false} transition={{duration:.3}} className="branch-canvas" data-layout={layout} inert={!!pending||!!undoing||adding!==undefined} ref={canvas} title={t("treeZoom")}
      onPointerDown={e=>{
        if(e.button!==0||(e.target as Element).closest("button,input,select")||e.ctrlKey||e.metaKey)return;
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
      onDoubleClickCapture={e=>{if(e.ctrlKey||e.metaKey)e.stopPropagation();}}><ul style={{zoom}}>{children.get(null)?.map(card)}</ul></motion.div>
      <button disabled={!!pending||!!undoing||adding!==undefined} className="branch-expand" aria-expanded={big} title={t(big?"shrinkTree":"growTree")} onClick={()=>{if(big)void document.exitFullscreen();else void board.current?.requestFullscreen().catch(()=>fail("fullDenied"));}}>
        {big?<Minimize2 size={17}/>:<Maximize2 size={17}/>}
      </button>
      {pending?.to&&<motion.div className="branch-shade" initial={{opacity:.6}} animate={{opacity:1}} transition={{duration:.16}}>
        <motion.div role="alertdialog" aria-labelledby={group+"merge"} aria-describedby={group+"impact"} className="branch-confirm"
          initial={{scale:.94,y:10}} animate={{scale:1,y:0}} transition={{type:"spring",stiffness:390,damping:26}}
          onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();if(!working){confirm(undefined);fail("");}}}}>
          <strong id={group+"merge"}>{t("mergeAsk")}</strong>
          <small id={group+"impact"}><b>{pending.from.name} → {pending.to.name}</b><br/>{t(pending.from.level==="sub"?"mergeSub":"mergeBranch")}</small>
          {issue&&<small role="alert">{t(issue)}</small>}
          <button autoFocus disabled={working} onClick={()=>{confirm(undefined);fail("");}}>{t("cancel")}</button>
          <button className="primary" disabled={busy||working} aria-busy={working} onClick={apply}>
            {working&&<LoaderCircle className="tree-spinner" size={16}/>}{t("mergeNow")}
          </button>
        </motion.div>
      </motion.div>}
    </div>
    {selected&&<div className="branch-caption">
      <strong>{selected.name}</strong>
      {selected.level==="sub"&&<button onClick={()=>visit(selected)}>{t(selected.items?"linkedItems":"analyseLines")} ↗</button>}
      <button onClick={()=>{select("");moved();}} aria-label={t("cancel")}><X size={15}/></button>
    </div>}
    <details className="branch-shared">
      <summary>{t("overlaps")} · {selected?.name??t("familyHome")}</summary>
      <select aria-label={t("overlaps")} value={kind} onChange={e=>pick(e.target.value)}>
        <option value="supplier">{t("supplier")}</option><option value="item">{t("item")}</option><option value="document">{t("specLinks")}</option>
      </select>
      {!plant&&<div className="branch-sites"><button aria-pressed={!subset.length} onClick={()=>choose([])}>{t("allPlants")}</button>
        {plants?.map(p=><button key={p.id} title={p.name} aria-pressed={subset.includes(p.id)}
          onClick={()=>choose(subset.includes(p.id)?subset.filter(id=>id!==p.id):[...subset,p.id])}>{p.code}</button>)}
      </div>}
      <small>{t("sharedHelp")}</small>
      {!loading&&!common.length&&<p>{t("noOverlap")}</p>}
      {common.map(({row,sites,erp})=><button key={row.id} disabled={row.kind==="document"} onClick={()=>jump({kind:row.kind==="item"?"item":"supplier",code:row.code})}>
        <strong>{row.code} · {row.name}</strong><small>{[...sites].join(", ")} · {[...erp].join(", ")}</small>
      </button>)}
    </details>
  </div></LayoutGroup></MotionConfig>;
}
