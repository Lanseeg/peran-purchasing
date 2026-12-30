export type ImportSite={
  name:string; address:string; city:string; postcode:string; country:string;
  latitude:number|null; longitude:number|null;
};

export function normalizeSite(site:ImportSite,code:string){
  const clean=(value:string,max=180)=>{
    if(typeof value!=="string"||value.length>max||/[\x00-\x1f]/.test(value))throw Error("layout");
    return value.trim();
  };
  const {latitude,longitude}=site;
  const details={address:clean(site.address),postcode:clean(site.postcode),city:clean(site.city),country:clean(site.country)};
  if(latitude!==null||longitude!==null){
    if(latitude===null||longitude===null||!Number.isFinite(latitude)||!Number.isFinite(longitude)||
       Math.abs(latitude)>90||Math.abs(longitude)>180||!Object.values(details).some(Boolean))throw Error("layout");
  }
  return {name:clean(site.name,120)||code,latitude,longitude,details};
}
