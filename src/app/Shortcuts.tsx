import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";
import {Star, LayoutGrid} from "lucide-react";
import {keys as allKeys, modules, type Module} from "./registry";

const keys=allKeys.filter(k=>k!=="lineAnalysis");
type Point = {x:number; y:number};
type Layout = Partial<Record<Module, Point>>;
const width=112, height=104;

function read(key:string):Layout {
  try {
    const saved=JSON.parse(localStorage.getItem(key) ?? "{}");
    const result:Layout={};
    for(const k of keys) {
      const p=saved?.[k];
      if(Number.isInteger(p?.x) && Number.isInteger(p?.y)) result[k]=p;
    }
    return result;
  } catch { return {}; }
}

// On resize, fit icons into free cells without overwriting the user's saved layout.
function fit(saved:Layout, columns:number, rows:number){
  const cells=new Set<number>();
  const layout:Layout={};
  for(const k of keys){
    const p=saved[k];
    if(!p || p.x<0 || p.y<0 || p.x>=columns || p.y>=rows) continue;
    const index=p.x*rows+p.y;
    if(!cells.has(index)){layout[k]=p;cells.add(index);}
  }
  let index=0;
  for(const k of keys) if(!layout[k]){
    while(cells.has(index)) index++;
    layout[k]={x:Math.floor(index/rows),y:index%rows};
    cells.add(index);
  }
  return layout;
}

type Props={
  workspace:boolean;storage:string;floating:boolean; opened:Module[];open:(key:Module)=>void;
  reset:()=>void;favorites:()=>void;
};
export function Shortcuts({workspace,storage,floating,opened,open,reset,favorites}:Props){
  const {t}=useTranslation();
  const nav=useRef<HTMLElement>(null);
  const [size,resize]=useState({columns:1,rows:4});
  const [saved,save]=useState(()=>read(storage));
  const [menu,show]=useState<Point>();
  const [ghost,move]=useState<(Point & {key:Module})>();
  const drag=useRef<{key:Module;id:number;start:Point;moved:boolean}|null>(null);
  useEffect(()=>{
    const root=nav.current!;
    const observer=new ResizeObserver(()=>{
      resize({columns:Math.max(1,Math.floor(root.clientWidth/width)),rows:Math.max(1,Math.floor(root.clientHeight/height))});
      drag.current=null;move(undefined);show(undefined);
    });
    observer.observe(root);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!menu)return;
    const close=(e:PointerEvent)=>{if(!(e.target as Element).closest(".desk-menu"))show(undefined);};
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape")show(undefined);};
    window.addEventListener("pointerdown",close);
    window.addEventListener("keydown",esc);
    return ()=>{window.removeEventListener("pointerdown",close);window.removeEventListener("keydown",esc);};
  },[menu]);
  const layout=fit(saved,size.columns,size.rows);
  function cell(x:number,y:number){
    const rect=nav.current!.getBoundingClientRect();
    return {x:Math.max(0,Math.min(size.columns-1,Math.floor((x-rect.left)/width))),
      y:Math.max(0,Math.min(size.rows-1,Math.floor((y-rect.top)/height)))};
  }
  function place(key:Module,p:Point){
    const other=keys.find(k=>layout[k]?.x===p.x && layout[k]?.y===p.y);
    const next={...layout};
    if(other)next[other]=layout[key];
    next[key]=p;
    save(next);
    try {localStorage.setItem(storage,JSON.stringify(next));}catch{}
  }
  return <nav ref={nav} className={floating?"shortcuts movable":"shortcuts"} aria-label={t("deskApps")}
    onContextMenu={e=>{
      if(!floating)return;
      e.preventDefault();
      show({x:Math.max(0,Math.min(e.clientX,window.innerWidth-246)),y:Math.max(0,Math.min(e.clientY,window.innerHeight-126))});
    }}>
    {keys.filter(k=>workspace||(k!=="procurement"&&k!=="orders"&&k!=="reviews"&&k!=="technical")).map(key=>{
      const Icon=modules[key].Icon;
      const p=ghost?.key===key?ghost:layout[key]!;
      return <button key={key} aria-label={t(key)} data-app={key} aria-pressed={opened.includes(key)}
        className={ghost?.key===key?"moving":""}
        style={floating?{left:p.x*width,top:p.y*height}:undefined}
        title={floating?t("moveShortcut"):t(key)}
        onPointerDown={e=>{
          if(!floating||e.button!==0||!e.isPrimary)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={key,id:e.pointerId,start:{x:e.clientX,y:e.clientY},moved:false};
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d||d.id!==e.pointerId||d.key!==key)return;
          if(Math.hypot(e.clientX-d.start.x,e.clientY-d.start.y)>6)d.moved=true;
          if(d.moved)move({key,...cell(e.clientX,e.clientY)});
        }}
        onPointerCancel={()=>{drag.current=null;move(undefined);}}
        onPointerUp={e=>{
          const d=drag.current;
          if(d?.id!==e.pointerId)return;
          if(d.moved)place(key,cell(e.clientX,e.clientY));
          move(undefined);
        }}
        onLostPointerCapture={()=>move(undefined)}
        onClick={e=>{
          const moved=drag.current?.moved && e.detail>0;
          drag.current=null;
          if(!moved)open(key);
        }}>
        <Icon/>{t(key==="procurement"?"pcShort":key)}
      </button>;
    })}
    {menu && <div className="desk-menu" style={{left:menu.x,top:menu.y}}>
      <button autoFocus onClick={()=>{show(undefined);favorites();}}><Star/>{t("favorites")}</button>
      <button onClick={()=>{show(undefined);reset();}}><LayoutGrid/>{t("resetApps")}</button>
    </div>}
  </nav>;
}
