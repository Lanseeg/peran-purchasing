import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";

// The button is also usable by keyboard, without IntersectionObserver, or after a network error.
export function More({load,disabled=false,error=false,shown,total}:{
  load:()=>void;disabled?:boolean;error?:boolean;shown:number;total:number
}){
  const button=useRef<HTMLButtonElement>(null);
  const {t}=useTranslation();
  useEffect(()=>{
    const el=button.current;
    if(!el||disabled||error||typeof IntersectionObserver==="undefined")return;
    const root=el.closest(".content");
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();load();}
    },{root,rootMargin:"0px 0px 180px"});
    observer.observe(el);
    return ()=>observer.disconnect();
  },[disabled,error,load,shown,total]);
  if(shown>=total)return null;
  return <button type="button" className="pp-more" ref={button} disabled={disabled} onClick={load}>
    <span aria-live="polite">{t(error?"refreshData":disabled?"poLoading":"krMore")} · {shown} / {total}</span>
  </button>;
}

// Restore the directory position when leaving a record, unless the data was refreshed.
export function useListPosition(source:object,detail:boolean){
  const panel=useRef<HTMLElement>(null);
  const position=useRef<{source:object;top:number}|null>(null);
  useLayoutEffect(()=>{
    const scroller=panel.current?.closest(".content");
    if(!scroller)return;
    if(detail)scroller.scrollTop=0;
    else if(position.current?.source===source)scroller.scrollTop=position.current.top;
    else if(position.current)scroller.scrollTop=0;
    if(!detail)position.current=null;
  },[source,detail]);
  function remember(){
    position.current={source,top:panel.current?.closest(".content")?.scrollTop??0};
  }
  return {panel,remember};
}

type Page<T>={rows:T[];filter:{page:number;query:string};matches:number;pages:number};
export function useDirectory<T extends {code:string}>(kind:"supplier"|"item",first:Page<T>,organization:string,expectedUser:string){
  const [extra,set]=useState<{first:Page<T>;page:number;rows:T[]}>();
  const [loading,wait]=useState(false);
  const [failed,fail]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>{
    set(undefined);wait(false);fail(false);
    return ()=>{pending.current?.abort();pending.current=null;};
  },[first,organization,expectedUser]);
  const current=extra?.first===first?extra:undefined;
  const rows=current?.rows??first.rows;
  const page=current?.page??first.filter.page;
  async function load(){
    if(pending.current||page>=first.pages)return;
    const c=new AbortController();
    pending.current=c;wait(true);fail(false);
    try{
      const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)]),
        body:JSON.stringify({action:"directory",organization,expectedUser,kind,filter:{...first.filter,page:page+1}})});
      if(!response.ok)throw Error();
      const next:Page<T>=await response.json();
      if(c.signal.aborted)return;
      if(next.filter.page!==page+1 || next.matches!==first.matches || !next.rows.length ||
        new Set([...rows,...next.rows].map(r=>r.code)).size!==rows.length+next.rows.length)throw Error();
      set({first,page:page+1,rows:[...rows,...next.rows]});
    }catch{if(!c.signal.aborted)fail(true);}
    finally{if(!c.signal.aborted){pending.current=null;wait(false);}}
  }
  return {rows,loading,failed,load};
}
