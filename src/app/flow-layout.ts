type Point={x:number;y:number};
export type Box=Point&{width:number;height:number};
type Branch={id:string;parent:string|null};

// Prefer the pointer. Otherwise accept a substantial overlap, even when
// the grip on the left of the moving card is outside the destination.
export function nearestDrop(boxes:Map<string,Box>,cursor:Point,moving:Box,previous?:string){
  let best:string|undefined,score=0;
  for(const [id,b] of boxes){
    const w=Math.min(moving.x+moving.width,b.x+b.width)-Math.max(moving.x,b.x);
    const h=Math.min(moving.y+moving.height,b.y+b.height)-Math.max(moving.y,b.y);
    const inside=cursor.x>=b.x&&cursor.x<=b.x+b.width&&cursor.y>=b.y&&cursor.y<=b.y+b.height;
    const overlap=Math.max(w,0)*Math.max(h,0)/Math.min(moving.width*moving.height,b.width*b.height);
    if(!inside&&overlap<(previous===id ? .30:.45))continue;
    const weight=(inside?2:0)+overlap+(id===previous ? .08:0);
    if(weight>score){best=id;score=weight;}
  }
  return best;
}

// Reserve each subtree's full vertical extent, including expanded item lists.
export function alignBranches(nodes:Branch[],heights:Map<string,number>){
  const children=new Map<string|null,string[]>(),result=new Map<string,Point>();
  const visible=new Set(nodes.map(n=>n.id));
  for(const node of nodes){
    const parent=node.parent&&visible.has(node.parent)?node.parent:null;
    const group=children.get(parent)??[];
    group.push(node.id);children.set(parent,group);
  }
  function place(id:string,x:number,top:number):number{
    let y=top;
    for(const child of children.get(id)??[])y=place(child,x+390,y)+28;
    const height=heights.get(id)??104;
    const bottom=Math.max(top+height,y-28);
    result.set(id,{x,y:top+(bottom-top-height)/2});
    return bottom;
  }
  let top=0;
  for(const id of children.get(null)??[])top=place(id,0,top)+52;
  return result;
}
