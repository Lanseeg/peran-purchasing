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
  return nodes.map(n=>{
    const path=[n];
    let cursor=n;
    while(cursor.treeParent||cursor.parent){
      const parent=index.get(cursor.treeParent||cursor.parent!);
      if(!parent||path.length>=nodes.length)break;
      path.unshift(parent);cursor=parent;
    }
    const active=path[0].level==="family"&&path.every(row=>!row.archived);
    return {id:n.id,name:path.map(row=>row.name).join(" › "),active,
      family:path[0].name,category:path[1]?.name,leaf:n.name};
  }).sort((a,b)=>a.name.localeCompare(b.name));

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
  if(branch && !branch.directItems && !branch.directLines && !branch.archived && children.length===1 && !children[0].archived &&
    repeatsCategory(branch.name,children[0].name)) return {category,sub:children[0].id};
  return {category};
}

/** A leaf links directly to items. On mixed branches the parent's own
 * bucket is distinct from its children and must not reopen the parent. */
export function branchSlice(nodes:Segment[],id:string,current?:string):import("../db/purchasing").Slice{
  if(id==="none")return {category:"none"};
  if(id===current)return {sub:id};
  const node=nodes.find(n=>n.id===id);
  if(!node)return {sub:id};
  const hasChildren=nodes.some(n=>(n.treeParent??n.parent)===id&&(!n.archived||n.lines));
  if(!hasChildren)return {sub:id};
  if(node.level==="category"){
    const path=categorySlice(nodes,id);
    if(path.sub)return {sub:path.sub};
  }
  return {treeParent:id,rank:node.level==="family"?"category":undefined};
}

type Axis=import("./spend-preference").SpendAxis;
type Scope=import("../db/purchasing").Slice;

// Breadcrumbs define the scope. Only the grouping changes within that scope.
export function availableAxes(axes:readonly Axis[],scope:Scope,siteInPath:boolean){
  return axes.filter(axis=>{
    if(axis==="plants")return !siteInPath;
    if(scope.focus)return axis===(scope.focus.kind==="item"?"supplier":"item");
    if(scope.sub)return axis==="supplier"||axis==="item";
    if(scope.treeParent||scope.category)return axis!=="family";
    return true;
  });
}
