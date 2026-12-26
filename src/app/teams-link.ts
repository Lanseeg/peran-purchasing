const origins=new Set(["https://teams.microsoft.com","https://teams.cloud.microsoft","https://teams.live.com","https://teams.ms"]);
export type TeamsMode="link"|"chat"|"audio"|"video";

export function teamsLink(raw:unknown,mode:TeamsMode="link"){
  if(raw==null||raw==="")return null;
  if(typeof raw!=="string"||/[\p{Cc}]/u.test(raw))throw Error("INVALID_TEAMS");
  let value=raw.trim();
  if(!value)return null;
  if(mode!=="link"){
    if(!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(value))throw Error("INVALID_TEAMS");
    const path=mode==="chat"?"chat":"call";
    value="https://teams.microsoft.com/l/"+path+"/0/0?users="+encodeURIComponent(value).replace("%40","@")+(mode==="video"?"&withVideo=true":"");
  }
  value=value.replace(/^msteams:\/\//i,"https://");
  if(/^teams\./i.test(value))value="https://"+value;
  let url:URL;
  try{url=new URL(value);}catch{throw Error("INVALID_TEAMS");}
  if(url.protocol!=="https:"||!origins.has(url.origin)||url.username||url.password||url.href.length>2048)throw Error("INVALID_TEAMS");
  return url.href;
}

export function teamsMode(link:string):TeamsMode{
  if(link.startsWith("https://teams.microsoft.com/l/chat/0/0?users="))return "chat";
  if(link.startsWith("https://teams.microsoft.com/l/call/0/0?users="))return link.includes("&withVideo=true")?"video":"audio";
  return "link";
}
