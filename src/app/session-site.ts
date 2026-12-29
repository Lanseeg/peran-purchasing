export const siteStorage="peran.window.sites";
export type WindowSites=Record<string,string>;

export function readSites():WindowSites{
  try{
    const value=JSON.parse(sessionStorage.getItem(siteStorage)??"{}");
    return Object.fromEntries(Object.entries(value).filter(([,id])=>typeof id==="string"&&id.length>0&&id.length<=40)) as WindowSites;
  }catch{return {};}
}

export function windowSite<T extends {id:string}>(sites:T[],choices:WindowSites,key:string){
  return sites.find(site=>site.id===choices[key]);
}

export function activeSites<T extends {archived:boolean}>(sites:T[]){
  return sites.filter(site=>!site.archived);
}

export function pruneSites(choices:WindowSites,scope:string,sites:{id:string}[]){
  const active=new Set(sites.map(site=>site.id));
  const stale=Object.keys(choices).filter(key=>key.startsWith(scope)&&!active.has(choices[key]));
  if(!stale.length)return choices;
  const next={...choices};
  for(const key of stale)delete next[key];
  return next;
}
