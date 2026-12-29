import {useLayoutEffect,useRef,type PointerEvent,type ReactNode,type RefObject} from "react";
import type {Segment} from "../db/segments";

type Point={x:number;y:number};
type Positions=Map<string,Point>;

// Start from the user's current layout, including its zoom and collapsed branches.
export function capturePositions(canvas:HTMLElement|null,zoom:number,positions:Positions){
  const list=canvas?.querySelector(":scope > ul");
  if(!list)return;
  const root=list.getBoundingClientRect();
  for(const card of list.querySelectorAll<HTMLElement>("[data-branch]")){
    const id=card.dataset.branch!;
    if(positions.has(id))continue;
    const rect=card.getBoundingClientRect();
    positions.set(id,{x:Math.max(0,(rect.left-root.left)/zoom),y:Math.max(0,(rect.top-root.top)/zoom)});
  }
}

type Props={
  nodes:Segment[];hierarchy:Segment[];zoom:number;positions:RefObject<Positions>;
  render:(n:Segment)=>ReactNode;
};

export function FreeBoard({nodes,hierarchy,zoom,positions,render}:Props){
  const board=useRef<HTMLDivElement>(null);
  const gesture=useRef<{pointer:number;x:number;y:number;left:number;top:number;start:Positions} | null>(null);
  const redraw=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{
    const root=board.current!;
    const items=new Map(Array.from(root.querySelectorAll<HTMLElement>(":scope > ul > li[data-node]"),li=>[li.dataset.node!,li] as const));
    const sizes=new Map<string,{w:number;h:number}>();
    const paths=root.querySelectorAll("path");
    const coords=positions.current;
    function draw(){
      let right=0,bottom=0;
      nodes.forEach(({id,parent},i)=>{
        const p=coords.get(id)!,size=sizes.get(id)!;
        const li=items.get(id)!;
        li.style.translate=p.x+"px "+p.y+"px";
        right=Math.max(right,p.x+size.w);
        bottom=Math.max(bottom,p.y+size.h);
        if(!parent||!sizes.has(parent))return;
        const start=coords.get(parent)!,box=sizes.get(parent)!;
        const x=start.x+box.w/2,y=start.y+box.h/2;
        const tx=p.x+size.w/2,ty=p.y+size.h/2;
        const mid=(x+tx)/2;
        paths[i].setAttribute("d","M"+x+" "+y+" C"+mid+" "+y+" "+mid+" "+ty+" "+tx+" "+ty);
      });
      root.style.width=Math.ceil(right+360)+"px";
      root.style.height=Math.ceil(bottom+220)+"px";
    }
    function measure(){
      let bottom=0;
      for(const [id,li] of items){
        const el=li.firstElementChild as HTMLElement;
        const size={w:el.offsetWidth,h:el.offsetHeight};
        sizes.set(id,size);
        const point=coords.get(id);
        if(point)bottom=Math.max(bottom,point.y+size.h+20);
      }
      // Newly created or first unfolded cards need a vacant slot.
      for(const n of nodes)if(!coords.has(n.id)){
        const parent=n.parent?coords.get(n.parent):undefined;
        const x=parent?parent.x+360:0;
        let y=parent?.y??bottom;
        const size=sizes.get(n.id)!;
        const occupied=[...sizes].flatMap(([id,box])=>{
          const p=coords.get(id);
          return p&&p.x<x+size.w+12&&p.x+box.w+12>x?[{top:p.y,end:p.y+box.h+16}]:[];
        }).sort((a,b)=>a.top-b.top);
        for(const slot of occupied)if(y+size.h+12>slot.top&&y<slot.end)y=slot.end;
        coords.set(n.id,{x,y});
        bottom=Math.max(bottom,y+size.h+20);
      }
      draw();
    }
    redraw.current=draw;
    measure();
    const observer=new ResizeObserver(measure);
    items.forEach(el=>observer.observe(el.firstElementChild!));
    return ()=>observer.disconnect();
  },[nodes,positions,zoom]);

  // Include folded descendants that already have a saved position.
  function moving(id:string,solo:boolean){
    const start:Positions=new Map();
    const children=new Map<string,string[]>();
    if(!solo)for(const n of hierarchy)if(n.parent){
      const ids=children.get(n.parent)??[];
      ids.push(n.id);children.set(n.parent,ids);
    }
    function collect(key:string){
      const point=positions.current.get(key);
      if(point)start.set(key,point);
      children.get(key)?.forEach(collect);
    }
    collect(id);
    return start;
  }
  function translate(start:Positions,dx:number,dy:number){
    // Clamp the whole branch together, preserving the spacing between cards.
    for(const p of start.values()){
      dx=Math.max(dx,-p.x);dy=Math.max(dy,-p.y);
    }
    for(const [id,p] of start)positions.current.set(id,{x:p.x+dx,y:p.y+dy});
    redraw.current();
  }
  function begin(e:PointerEvent<HTMLDivElement>){
    const handle=(e.target as Element).closest<HTMLElement>(".branch-grip");
    if(!handle||e.button!==0||!e.isPrimary||e.ctrlKey||e.metaKey)return;
    const li=handle.closest<HTMLElement>("[data-node]")!;
    const id=li.dataset.node!;
    const canvas=board.current!.parentElement!;
    const start=moving(id,e.shiftKey);
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);
    li.style.zIndex="2";
    gesture.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,left:canvas.scrollLeft,top:canvas.scrollTop,start};
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const g=gesture.current;
    if(!g||e.pointerId!==g.pointer)return;
    const canvas=board.current!.parentElement!;
    const dx=(e.clientX-g.x+canvas.scrollLeft-g.left)/zoom;
    const dy=(e.clientY-g.y+canvas.scrollTop-g.top)/zoom;
    translate(g.start,dx,dy);
  }
  return <div ref={board} className="branch-free" style={{zoom}}
    onPointerDown={begin} onPointerMove={move}
    onLostPointerCapture={e=>{
      if(gesture.current?.pointer!==e.pointerId)return;
      gesture.current=null;
      const li=(e.target as Element).closest<HTMLElement>("[data-node]");
      if(li)li.style.zIndex="";
    }}
    onKeyDown={e=>{
      const handle=(e.target as Element).closest(".branch-grip");
      if(!handle||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const id=handle.closest<HTMLElement>("[data-node]")!.dataset.node!;
      const step=8;
      translate(moving(id,e.shiftKey),e.key==="ArrowLeft"?-step:e.key==="ArrowRight"?step:0,
        e.key==="ArrowUp"?-step:e.key==="ArrowDown"?step:0);
      handle.scrollIntoView({block:"nearest",inline:"nearest"});
    }}>
    <svg aria-hidden="true" width="100%" height="100%">{nodes.map(n=><path key={n.id}/>)}</svg>
    <ul>{nodes.map(render)}</ul>
  </div>;
}
