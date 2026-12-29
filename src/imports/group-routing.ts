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
      const roots=nodes.filter(r=>r.kind==="families"&&r.name==="À organiser");
      if(roots.length>1||roots[0]?.archived){issue(n,"catalog");return null;}
      function add(kind:"families"|"categories"|"subcategories",name:string,parent:string|null){
        const id=create(kind,{name,...(kind==="categories"?{family_id:parent}:kind==="subcategories"?{category_id:parent}:{})});
        const node={id,kind,name,parent,archived:false};
        nodes.push(node);catalogNodes.set(id,node);
        return id;
      }
      const root=roots[0]?.id??add("families","À organiser",null);
      let label=group+(v.groupName?" · "+v.groupName:"");
      if(nodes.some(r=>r.parent===root&&r.name.toLowerCase()===label.toLowerCase()))label+=" ("+source+")";
      if(label.length>200||nodes.some(r=>r.parent===root&&r.name.toLowerCase()===label.toLowerCase())){
        issue(n,"catalog");return null;
      }
      leaf=add("subcategories",group,add("categories",label,root));
      destinations.set(group,leaf);
      create("group_destinations",{source_key:source,group_code:group,subcategory_id:leaf});
    }
    const sub=catalogNodes.get(leaf),category=catalogNodes.get(sub?.parent??""),family=catalogNodes.get(category?.parent??"");
    if(!sub||!category||!family||sub.archived||category.archived||family.archived){issue(n,"catalog");return null;}
    if(repeatsCategory(category.name,sub.name))repeatedGroups.add(group);
    routes.set(group,[family.name,category.name,sub.name].join(" › "));
    labels?.push(family.name,category.name,sub.name);
    return leaf;
  }
  return {routes,repeatedGroups,groupFor};
}
