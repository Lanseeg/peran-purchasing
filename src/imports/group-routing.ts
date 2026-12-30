import {repeatsCategory} from "./category-path.ts";

type Branch={kind:string;id:string;parent:string|null;name:string;archived:boolean};
type Add=(kind:"families"|"categories"|"subcategories"|"group_destinations",values:Record<string,string|null>)=>string;

// Bindings supplied by the caller are already scoped to one organization and ERP client.
export function groupRouting(source:string,nodes:Branch[],bindings:{group_code:string;subcategory_id:string}[],create:Add,issue:(n:number,reason:string)=>void){
  const destinations=new Map<string,string>(bindings.map(r=>[r.group_code,r.subcategory_id]));
  const catalogNodes=new Map(nodes.map(r=>[r.id,r]));
  const routes=new Map<string,string>();
  const repeatedGroups=new Set<string>();
  function groupFor(v:{materialGroup?:string;groupName?:string},n:number,labels?:string[]){
    const group=v.materialGroup;
    if(!group)return null;
    let leaf=destinations.get(group);
    if(!leaf){
      // Unknown groups remain separate until the buyer explicitly consolidates them.
      // Archived families still reserve their names. Only unbound ERP groups
      // may use a fresh staging family. Never revive or redirect an old link.
      const families=nodes.filter(r=>r.kind==="families");
      let rootName="À organiser";
      let rootNode=families.find(r=>r.name===rootName);
      if(rootNode?.archived){
        const base=rootName+" · "+source;
        rootName=base;
        for(let i=2;families.some(r=>r.name===rootName&&r.archived);i++)rootName=base+" ("+i+")";
        rootNode=families.find(r=>r.name===rootName);
      }
      function add(kind:"families"|"categories"|"subcategories",name:string,parent:string|null){
        const id=create(kind,{name,...(kind==="categories"?{family_id:parent}:kind==="subcategories"?{category_id:parent}:{})});
        const node={id,kind,name,parent,archived:false};
        nodes.push(node);catalogNodes.set(id,node);
        return id;
      }
      const root=rootNode?.id??add("families",rootName,null);
      let label=group+(v.groupName?" · "+v.groupName:"");
      if(nodes.some(r=>r.parent===root&&r.name.toLowerCase()===label.toLowerCase()))label+=" ("+source+")";
      if(label.length>200||nodes.some(r=>r.parent===root&&r.name.toLowerCase()===label.toLowerCase())){
        issue(n,"groupLabel");return null;
      }
      leaf=add("categories",label,root);
      destinations.set(group,leaf);
      create("group_destinations",{source_key:source,group_code:group,subcategory_id:leaf});
    }
    const path:Branch[]=[];
    let cursor=catalogNodes.get(leaf);
    while(cursor&&!cursor.archived&&path.length<=catalogNodes.size){
      path.unshift(cursor);
      cursor=catalogNodes.get(cursor.parent??"");
    }
    if(cursor||!path.length||path[0].kind!=="families"||path[0].parent!=null||(path.length>1&&path[1].kind!=="categories")||
      path.slice(2).some(n=>n.kind!=="subcategories")){issue(n,"groupDestination");return null;}
    if(path.length===3&&repeatsCategory(path[1].name,path[2].name))repeatedGroups.add(group);
    const names=path.map(n=>n.name);
    routes.set(group,names.join(" › "));
    labels?.push(...names);
    return leaf;
  }
  return {routes,repeatedGroups,groupFor};
}
