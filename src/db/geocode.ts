// The address is the only supplier data sent to Photon. Never forward the full request.
export async function locateSite(change:Record<string,unknown>,request=fetch){
  const parts=[change.address,change.postcode,change.city,change.country];
  if(parts.some(v=>v!=null&&typeof v!=="string"))return;
  const q=parts.filter(Boolean).join(", ").trim();
  if(!change.address&&!change.city||q.length<3||q.length>550)return;
  try{
    const params=new URLSearchParams({q,limit:"1"});
    const res=await request("https://photon.komoot.io/api/?"+params,{
      signal:AbortSignal.timeout(3000),redirect:"error",cache:"no-store"
    });
    if(!res.ok)return;
    const match=(await res.json()).features?.[0];
    const coords=match?.geometry?.coordinates;
    if(!Array.isArray(coords)||coords.length!==2||!coords.every(Number.isFinite))return;
    if(change.postcode&&match.properties?.postcode&&String(change.postcode).trim()!==match.properties.postcode)return;
    const [lon,lat]=coords;
    if(Math.abs(lon)>180||Math.abs(lat)>90)return;
    return {latitude:lat.toFixed(7),longitude:lon.toFixed(7)};
  }catch{return;}
}
