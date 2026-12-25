export function invalid():never {throw Error("TECH_INVALID");}
export function field(value:unknown,max:number,optional=false){
  if(typeof value!=="string"||(!optional&&!value.trim())||value.trim().length>max||value.includes("\0"))invalid();
  return value.trim();
}
export function identifier(value:unknown){
  if(typeof value!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value))invalid();
  return value;
}
export function documentLink(input:unknown){
  const value=field(input,1000,true);
  if(!value)return "";
  let url:URL;
  try {url=new URL(value);}catch{invalid();}
  if(url.protocol!=="https:"||!url.hostname||url.username||url.password||url.href.length>1000)invalid();
  return url.href;
}
