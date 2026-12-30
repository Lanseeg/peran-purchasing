type Plant={code:string;name:string};

export function siteLabel(code:string,plants:Plant[]){
  const name=plants.find(p=>p.code===code)?.name;
  return name&&name!==code?name+" · "+code:code;
}

// Keep the same colour when a filter changes the order of the sites.
export function siteColor(code:string){
  let hue=0;
  for(const char of code)hue=(hue*31+char.charCodeAt(0))%360;
  return "hsl("+((hue*137)%360)+",62%,56%)";
}

export function siteImpacts(rows:{site:string;month:string;impact:number|null}[],months:string[],plants:Plant[]){
  const groups=new Map<string,Map<string,number>>();
  for(const {site,month,impact} of rows){
    if(impact===null)continue;
    const values=groups.get(site)??new Map<string,number>();
    values.set(month,(values.get(month)??0)+impact);
    groups.set(site,values);
  }
  return [...groups].map(([id,values])=>({
    id,label:siteLabel(id,plants),color:siteColor(id),values:months.map(m=>values.get(m)??0)
  }));
}
