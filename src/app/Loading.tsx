import {createContext,useContext,useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {motion,useReducedMotion} from "framer-motion";
import {Display} from "./Personal";
import {drawWave} from "./wave";

function Wave(){
  const ref=useRef<HTMLCanvasElement>(null);
  const {animations,light}=useContext(Display);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext("2d");
    if(!canvas||!ctx)return;
    let frame=0,last=-Infinity,visible=false;
    const start=performance.now();
    function paint(now:number){
      if(now-last>=1000/32){
        last=now;
        drawWave(ctx!,canvas!.clientWidth,canvas!.clientHeight,(now-start)/1000,light);
      }
      if(animations&&!reduced)frame=requestAnimationFrame(paint);
    }
    function sync(){
      cancelAnimationFrame(frame);
      if(!canvas||!ctx||!visible||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
      const dpr=Math.min(2,window.devicePixelRatio||1);
      canvas.width=Math.round(canvas.clientWidth*dpr);
      canvas.height=Math.round(canvas.clientHeight*dpr);
      ctx.scale(dpr,dpr);
      last=-Infinity;
      paint(performance.now());
    }
    const size=new ResizeObserver(sync);
    const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});
    size.observe(canvas);view.observe(canvas);
    document.addEventListener("visibilitychange",sync);
    return ()=>{size.disconnect();view.disconnect();cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",sync);};
  },[animations,reduced,light]);
  return <canvas aria-hidden="true" ref={ref}/>;
}

type Placeholder="rows"|"review"|"chart";
// Also covers chart bundles loaded lazily inside a secondary panel.
export const LoadingShape=createContext<Placeholder|undefined>(undefined);

function Skeleton({shape}:{shape:Placeholder}){
  const count=shape==="review"?6:shape==="chart"?12:2;
  return <span aria-hidden="true" className={"pp-skeleton pp-skeleton-"+shape}>
    {Array.from({length:count},(_,i)=><span key={i}/>)}
  </span>;
}

export function Loading({compact=false,label,shape}:{compact?:boolean;label?:string;shape?:Placeholder}){
  const inherited=useContext(LoadingShape);
  const placeholder=compact?undefined:shape??inherited;
  const [ready,set]=useState(false);
  const {t}=useTranslation();
  const {animations}=useContext(Display);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const timer=setTimeout(()=>set(true),150);
    return ()=>clearTimeout(timer);
  },[]);
  if(!ready)return null;
  return <motion.span role="status" className={compact?"pp-dots":placeholder?"pp-placeholder":"pp-wave"}
    initial={animations&&!reduced?{opacity:0,y:4}:false} animate={{opacity:1,y:0}} transition={{duration:.18}}>
    {compact?<span aria-hidden="true"><i/><i/><i/></span>:placeholder?<Skeleton shape={placeholder}/>:<Wave/>}
    {placeholder||label===""?<small className="pp-status-text">{t("poLoading")}</small>:<small>{label??t("poLoading")}</small>}
  </motion.span>;
}
