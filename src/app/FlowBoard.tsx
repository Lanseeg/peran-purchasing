import {useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from "react";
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
type Props={nodes:Segment[];hierarchy:Segment[];zoom:number;positions:RefObject<Map<string,Point>>;
 render:(n:Segment)=>ReactNode;drop:(from:Segment,to:Segment)=>void; writable:boolean;scaled:(z:number)=>void};
export default function FreeBoard({nodes,hierarchy,zoom,positions,render,drop,writable,scaled}:Props){
  const root=useRef<HTMLDivElement>(null);
  const api=useRef<ReactFlowInstance<CardNode>|null>(null);
  const drag=useRef<{id:string;start:Map<string,Point>;solo:boolean}|null>(null);
  const [offsets,set]=useState<Map<string,Point>>(new Map());
  const coords=positions.current;
  const index=new Map(hierarchy.map(n=>[n.id,n]));
  const visible=new Set(nodes.map(n=>n.id));
  const [fallback]=useState(()=>new Map<string,Point>());
  const base=(id:string)=>coords.get(id)??fallback.get(id)!;
  let bottom=0;
  for(const n of nodes){
    const p=base(n.id);
    if(p)bottom=Math.max(bottom,p.y+150);
  }
  const cards:CardNode[]=nodes.map(n=>{
    if(!base(n.id)){
      const parent=n.parent?base(n.parent):undefined;
      fallback.set(n.id,{x:parent?parent.x+360:0,y:bottom});bottom+=150;
    }
    return {id:n.id,type:"branch",position:offsets.get(n.id)??base(n.id),dragHandle:".branch-grip",data:{content:render(n)}};
  });
  const edges=nodes.flatMap(n=>n.parent&&visible.has(n.parent)?[{id:n.id,source:n.parent,target:n.id}]:[]);
  useLayoutEffect(()=>{
    for(const [id,p] of fallback)if(!coords.has(id))coords.set(id,p);
    if(api.current&&Math.abs(api.current.getZoom()-zoom)>.001)void api.current.zoomTo(zoom);
  },[zoom,nodes,coords,fallback]);
  const marked=useRef<HTMLElement|null>(null);
  function target(e:MouseEvent|TouchEvent,from:Segment){
    if(marked.current)delete marked.current.dataset.drop;
    marked.current=null;
    const point="changedTouches" in e?e.changedTouches[0]:e;
    if(!point||!writable||drag.current?.solo)return;
    for(const el of document.elementsFromPoint(point.clientX,point.clientY)){
      const card=el.closest<HTMLElement>("[data-branch]");
      if(!card||!root.current?.contains(card))continue;
      const id=card.dataset.branch!;
      if(drag.current?.start.has(id))continue;
      const dest=index.get(id);
      if(!dest)return;
      const action=dropAction(from,dest,index);
      card.dataset.drop=action;marked.current=card;
      if(action!=="invalid")return dest;
      return;
    }
  }
  return <div ref={root} className="branch-flow">
    <ReactFlow<CardNode> nodes={cards} edges={edges} nodeTypes={nodeTypes} minZoom={.45} maxZoom={2.5}
      defaultViewport={{x:18,y:70,zoom}} onInit={instance=>{api.current=instance;}}
      onMoveEnd={(_,view)=>scaled(view.zoom)} nodesConnectable={false} elementsSelectable={false}
      deleteKeyCode={null} zoomOnDoubleClick={false} autoPanOnNodeDrag
      onNodeDragStart={(event,node)=>{
        const solo=event.shiftKey;
        const start=new Map<string,Point>();
        for(const n of hierarchy)if(base(n.id)&&(n.id===node.id||!solo&&descends(n,node.id,index)))start.set(n.id,base(n.id));
        drag.current={id:node.id,start,solo};
      }}
      onNodesChange={changes=>{
        for(const c of changes)if(c.type==="position"&&c.position){
          const g=drag.current;
          if(!g){coords.set(c.id,c.position);set(new Map());continue;}
          if(g.id!==c.id)continue;
          const p=g.start.get(c.id)!;
          const next=new Map<string,Point>();
          for(const [id,a] of g.start)next.set(id,{x:a.x+c.position.x-p.x,y:a.y+c.position.y-p.y});
          set(next);
        }
      }}
      onNodeDrag={(event,node)=>{target(event,index.get(node.id)!);}}
      onNodeDragStop={(event,node)=>{
        const from=index.get(node.id)!,dest=target(event,from),g=drag.current;
        if(marked.current)delete marked.current.dataset.drop;
        marked.current=null;
        if(g&&!dest){
          const p=g.start.get(node.id)!;
          for(const [id,a] of g.start)coords.set(id,{x:a.x+node.position.x-p.x,y:a.y+node.position.y-p.y});
        }
        drag.current=null;set(new Map());
        if(dest)drop(from,dest);
      }}/>
  </div>;
}
