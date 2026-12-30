import {alignBranches,nearestDrop,type Box} from "./flow-layout";
import {useMemo,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from "react";
import {ReactFlow,Handle,Position,type Node,type NodeProps,type ReactFlowInstance} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type {Segment} from "../db/segments";
import {dropAction,descends} from "./tree-actions";
type Point={x:number;y:number};
type CardNode=Node<{content:ReactNode},"branch">;
function Branch({data}:NodeProps<CardNode>){
  return <><Handle type="target" position={Position.Left}/><ul>{data.content}</ul><Handle type="source" position={Position.Right}/></>;
}
const nodeTypes={branch:Branch};
type Props={reset:number;nodes:Segment[];hierarchy:Segment[];zoom:number;positions:RefObject<Map<string,Point>>;
 render:(n:Segment)=>ReactNode;drop:(from:Segment,to:Segment)=>void; writable:boolean;scaled:(z:number)=>void};
export default function FreeBoard({reset,nodes,hierarchy,zoom,positions,render,drop,writable,scaled}:Props){
  const root=useRef<HTMLDivElement>(null);
  const api=useRef<ReactFlowInstance<CardNode>|null>(null);
  type Drag={id:string;start:Map<string,Point>;boxes:Map<string,Box>;source:Box;marked?:string};
  const drag=useRef<Drag|null>(null);
  const [offsets,set]=useState<Map<string,Point>>(new Map());
  const coords=positions.current;
  const index=useMemo(()=>new Map(hierarchy.map(n=>[n.id,n])),[hierarchy]);
  const lastReset=useRef(reset);
  const [version,redraw]=useState(0);
  // Only rebuild the contents when FamilyTree changes. Pointer movements
  // update positions without remounting controls or rebuilding edges.
  const cards=useMemo(()=>{
    const result:CardNode[]=[];
    let bottom=0;
    for(const n of nodes){
      const p=coords.get(n.id);
      if(p)bottom=Math.max(bottom,p.y+150);
    }
    for(const n of nodes){
      let p=coords.get(n.id);
      if(!p){
        const parent=n.parent?coords.get(n.parent):undefined;
        p={x:parent?parent.x+390:0,y:bottom};bottom+=150;
      }
      result.push({id:n.id,type:"branch",position:p,dragHandle:".branch-grip",data:{content:render(n)}});
    }
    return result;
  },[nodes,render,coords,version]);
  const edges=useMemo(()=>{
    const visible=new Set(nodes.map(n=>n.id));
    return nodes.flatMap(n=>n.parent&&visible.has(n.parent)?[{id:n.id,source:n.parent,target:n.id}]:[]);
  },[nodes]);
  useLayoutEffect(()=>{
    for(const card of cards)if(!coords.has(card.id))coords.set(card.id,card.position);
    const flow=api.current;
    if(!flow)return;
    if(reset!==lastReset.current){
      lastReset.current=reset;
      const heights=new Map(flow.getNodes().map(n=>[n.id,n.measured?.height??104]));
      const aligned=alignBranches(nodes,heights);
      coords.clear();
      for(const [id,p] of aligned)coords.set(id,p);
      const first=nodes[0]?.id;
      const top=aligned.get(first)?.y??0;
      const middle=(root.current?.clientHeight??400)/2;
      const fitZoom=Math.min(zoom,Math.max(.45,((root.current?.clientWidth??390)-32)/318));
      void flow.setViewport({x:16,y:Math.min(76,middle-(top+48)*fitZoom),zoom:fitZoom});
      if(fitZoom!==zoom)scaled(fitZoom);
      redraw(v=>v+1);
    }else if(Math.abs(flow.getZoom()-zoom)>.001)void flow.zoomTo(zoom);
  },[zoom,nodes,coords,cards,reset,scaled]);
  const elements=useRef(new Map<string,HTMLElement>());
  function target(e:MouseEvent|TouchEvent,position:Point){
    const g=drag.current,flow=api.current;
    if(!g||!flow||!writable)return;
    const point="changedTouches" in e?e.changedTouches[0]:e;
    if(!point)return;
    const pointer=flow.screenToFlowPosition({x:point.clientX,y:point.clientY});
    const origin=g.start.get(g.id)!;
    const box={...g.source,x:g.source.x+position.x-origin.x,y:g.source.y+position.y-origin.y};
    const id=nearestDrop(g.boxes,pointer,box,g.marked);
    if(id!==g.marked){
      if(g.marked)elements.current.get(g.marked)?.removeAttribute("data-drop");
      g.marked=id;
      if(id)elements.current.get(id)?.setAttribute("data-drop",dropAction(index.get(g.id)!,index.get(id)!,index));
    }
    return id?index.get(id):undefined;
  }
  const moving=offsets.size?cards.map(n=>offsets.has(n.id)?{...n,position:offsets.get(n.id)!}:n):cards;
  return <div ref={root} className="branch-flow">
    <ReactFlow<CardNode> nodes={moving} edges={edges} nodeTypes={nodeTypes} minZoom={.45} maxZoom={2.5}
      defaultViewport={{x:18,y:70,zoom}} onInit={instance=>{api.current=instance;}}
      onMoveEnd={(_,view)=>scaled(view.zoom)} nodesConnectable={false} elementsSelectable={false}
      deleteKeyCode={null} zoomOnDoubleClick={false} autoPanOnNodeDrag={false}
      onNodeDragStart={(event,node)=>{
        const flow=api.current;
        if(!flow||!root.current)return;
        const start=new Map<string,Point>(),boxes=new Map<string,Box>();
        const from=index.get(node.id)!;
        const solo=event.shiftKey;
        for(const n of hierarchy){
          const p=coords.get(n.id);
          if(p&&(n.id===node.id||(!solo&&descends(n,node.id,index))))start.set(n.id,p);
        }
        elements.current.clear();
        let source:Box|undefined;
        const z=flow.getZoom();
        for(const el of root.current.querySelectorAll<HTMLElement>("[data-branch]")){
          const id=el.dataset.branch!;
          const dest=index.get(id);
          if(!dest)continue;
          elements.current.set(id,el);
          if(start.has(id)&&id!==node.id)continue;
          if(id!==node.id&&(solo||!writable||dropAction(from,dest,index)==="invalid"))continue;
          const rect=el.getBoundingClientRect();
          const b={...flow.screenToFlowPosition({x:rect.left,y:rect.top}),width:rect.width/z,height:rect.height/z};
          if(id===node.id)source=b;
          else boxes.set(id,b);
        }
        if(!source||!start.has(node.id))return;
        drag.current={id:node.id,start,boxes,source};
        for(const id of start.keys())elements.current.get(id)?.closest(".react-flow__node")?.setAttribute("data-moving","true");
      }}
      onNodesChange={changes=>{
        for(const c of changes)if(c.type==="position"&&c.position){
          const g=drag.current;
          if(!g){
            if(c.dragging===false)continue;
            coords.set(c.id,c.position);redraw(v=>v+1);continue;
          }
          if(g.id!==c.id)continue;
          const p=g.start.get(c.id)!;
          const next=new Map<string,Point>();
          for(const [id,a] of g.start)next.set(id,{x:a.x+c.position.x-p.x,y:a.y+c.position.y-p.y});
          set(next);
        }
      }}
      onNodeDrag={(event,node)=>{target(event,node.position);}}
      onNodeDragStop={(event,node)=>{
        const from=index.get(node.id),g=drag.current;
        if(!g)return;
        const dest=target(event,node.position);
        if(g.marked)elements.current.get(g.marked)?.removeAttribute("data-drop");
        const p=g.start.get(node.id)!;
        for(const [id,a] of g.start){
          elements.current.get(id)?.closest(".react-flow__node")?.removeAttribute("data-moving");
          if(!dest)coords.set(id,{x:a.x+node.position.x-p.x,y:a.y+node.position.y-p.y});
        }
        elements.current.clear();drag.current=null;set(new Map());redraw(v=>v+1);
        if(from&&dest)drop(from,dest);
      }}/>
  </div>;
}
