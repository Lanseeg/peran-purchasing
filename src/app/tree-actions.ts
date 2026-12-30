import type {Segment} from "../db/segments";
// Archive checks span all sites and periods, even if the displayed totals are filtered.
export function archiveLinks(n:Segment,children:number){
  return {
    archiveActive:n.items, archiveHidden:n.archivedItems??0, orderLines:n.lines??0,
    archiveChildren:children, archiveMappings:n.mappings??0, archiveRules:n.rules??0
  };
}
export function directLeaves(nodes:Segment[]){
  const parents=new Map(nodes.map(n=>[n.id,n]));
  const children=new Map<string,Segment[]>();
  for(const n of nodes)if(n.parent&&!n.archived){
    const rows=children.get(n.parent)??[];
    rows.push(n);children.set(n.parent,rows);
  }
  const direct=new Map<string,string>();
  for(const [id,rows] of children){
    const c=parents.get(id),leaf=rows[0];
    if(c?.directItems||c?.directLines||c?.level!=="category"||rows.length!==1||leaf.level!=="sub"||children.has(leaf.id))continue;
    const label=leaf.name.trim().toLowerCase();
    if(["général","general",c.name.toLowerCase(),c.name.split(" · ")[0].trim().toLowerCase()].includes(label))direct.set(id,leaf.id);
  }
  return direct;
}
export function descends(n:Segment,id:string,index:Map<string,Segment>){
  let parent=n.parent;
  while(parent){
    if(parent===id)return true;
    parent=index.get(parent)?.parent??null;
  }
  return false;
}
export function dropAction(from:Segment,to:Segment,index:Map<string,Segment>){
  if(from.id===to.id||from.archived||to.archived||descends(to,from.id,index)||from.parent===to.id)return "invalid";
  if(from.level===to.level)return from.level==="sub"?"choose":"merge";
  if(from.level==="category"&&to.level==="family"||from.level==="sub"&&to.level==="category")return "move";
  return "invalid";
}
