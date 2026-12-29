import {repeatsCategory} from "../imports/category-path.ts";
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
    const nested=[n.name];
    let parent=n.treeParent;
    while(parent){
      const ancestor=index.get(parent);
      if(!ancestor)break;
      nested.unshift(ancestor.name);parent=ancestor.treeParent;
    }
    const active=category?.level==="category" && family?.level==="family"
      && !n.archived && !category.archived && !family.archived;
    return {
      id:n.id,name:[family?.name,category?.name,...nested].join(" › "),active,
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

// Keep every branch reachable, including historical purchases on archived leaves.
export function categorySlice(nodes:Segment[],category:string) {
  const branch=nodes.find(n=>n.level==="category" && n.id===category);
  const children=nodes.filter(n=>n.level==="sub" && n.parent===category);
  if(branch && !branch.archived && children.length===1 && !children[0].archived &&
    repeatsCategory(branch.name,children[0].name)) return {category,sub:children[0].id};
  return {category};
}
