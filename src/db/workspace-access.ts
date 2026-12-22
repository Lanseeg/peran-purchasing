// Server policy. Only the boolean result is passed to the browser.
type Config = {
  NODE_ENV?:string; VERCEL_ENV?:string; PERAN_APP_ORIGIN?:string;
  PERAN_BETA_USERS?:string;
};
const canonical = "https://peran-purchasing.vercel.app";
const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
function users(env:Config){
  const ids=(env.PERAN_BETA_USERS??"").split(",").map(x=>x.trim().toLowerCase());
  return ids.every(id=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) ? ids : [];
}
export function mode(env:Config,host:string|null) {
  if(!host) return null;
  if(env.NODE_ENV==="development" && local.test(host)) return "local";
  if(env.NODE_ENV==="production" && env.VERCEL_ENV==="production" &&
    env.PERAN_APP_ORIGIN===canonical && "https://"+host===canonical && users(env).length)
    return "hosted";
  return null;
}
export function allowed(env:Config,id:string) {
  return users(env).includes(id.toLowerCase());
}
export function access(env:Config,headers:Headers) {
  const host=headers.get("host");
  const current=mode(env,host);
  if(!current) return 404;
  const site=headers.get("sec-fetch-site");
  if(headers.get("origin")!==(current==="local"?"http://":"https://")+host ||
    (site && site!=="same-origin") || headers.get("content-type")!=="application/json")
    return 403;
  return current;
}

// Limit actual bytes as well as declared size, including streamed requests.
export async function readJson(request:Request,limit:number) {
  if(Number(request.headers.get("content-length"))>limit) throw new RangeError();
  const reader=request.body?.getReader();
  if(!reader) throw new SyntaxError();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let text="",bytes=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>limit){void reader.cancel().catch(()=>{});throw new RangeError();}
      text+=decoder.decode(value,{stream:true});
    }
    const body=JSON.parse(text+decoder.decode());
    if(!body || typeof body!=="object" || Array.isArray(body)) throw new SyntaxError();
    return body;
  } finally {reader.releaseLock();}
}
