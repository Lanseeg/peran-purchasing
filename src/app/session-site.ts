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
