import type {Segment} from "../db/segments";

// Family totals include lines classified by a rule, even without an item.
// Include archived branches and count each line only at the root level.
export function unclassifiedLines(nodes:Segment[],activeLines:number) {
  const classified=nodes.reduce((sum,n)=>n.level==="family"?sum+(n.lines??0):sum,0);
  return activeLines-classified;
}

export function destinations(nodes:Segment[]) {
  const index=new Map(nodes.map(n=>[n.id,n]));
  return nodes.filter(n=>n.level==="sub").map(n=>{
    const category=index.get(n.parent??"");
    const family=index.get(category?.parent??"");
    const active=category?.level==="category" && family?.level==="family"
      && !n.archived && !category.archived && !family.archived;
    return {
      id:n.id,name:[family?.name,category?.name,n.name].join(" › "),active,
      family:family?.name,category:category?.name,leaf:n.name
    };
  });
}

// Offer the standard ERP path only when unique. Never save a rule implicitly.
export function matchingDestination(choices:ReturnType<typeof destinations>,source:string,group:string) {
  if(!source || !group) return;
  const matches=choices.filter(n=>n.active && n.family==="ERP · "+source &&
    n.category?.split(" · ")[0]===group && n.leaf===group);
  return matches.length===1 ? matches[0] : undefined;
}
