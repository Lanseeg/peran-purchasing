import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {init,registerMap,use} from "echarts/core";
import {GeoComponent} from "echarts/components";
import {ScatterChart} from "echarts/charts";
import {CanvasRenderer} from "echarts/renderers";
import type {Details} from "../db/partners";

use([GeoComponent,ScatterChart,CanvasRenderer]);
type City=[string,string,string,number,number];
const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();

export default function SiteMap({locations}:{locations:Details["locations"]}){
  const host=useRef<HTMLDivElement>(null);
  const {t}=useTranslation();
  const [label,set]=useState("");
  useEffect(()=>{
    const node=host.current!;
    const c=new AbortController();
    let dispose=()=>{};
    async function draw(){
      const [world,cities]=await Promise.all(["world","cities"].map(async file=>{
        const res=await fetch("/peran-"+file+".json",{signal:c.signal});
        if(!res.ok)throw Error();
        return res.json();
      }));
      if(c.signal.aborted)return;
      const points=locations.filter(l=>!l.archived).flatMap(l=>{
        if(l.longitude!=null&&l.latitude!=null)return [{name:l.name,value:[+l.longitude,+l.latitude]}];
        const city=norm(l.city??""),country=norm(l.country??"");
        const matches=(cities as City[]).filter(([name,iso,nation])=>norm(name)===city&&(!country||
          [iso,nation,iso?.length===2&&/^[A-Z]{2}$/.test(iso)?new Intl.DisplayNames("fr",{type:"region"}).of(iso):""].some(s=>s&&norm(s)===country)));
        return matches.length===1?[{name:l.name,value:matches[0].slice(3).map(Number)}]:[];
      });
      if(!points.length){set(t("mapNone18"));return;}
      set(points.map(p=>p.name).join(" · ")+" · "+points.length+"/"+locations.filter(l=>!l.archived).length);
      registerMap("peran-world",world);
      const chart=init(node);
      const xs=points.map(p=>p.value[0]),ys=points.map(p=>p.value[1]);
      const x=Math.min(...xs),y=Math.min(...ys),dx=Math.max(...xs)-x,dy=Math.max(...ys)-y;
      function paint(){
        const ratio=node.clientWidth/Math.max(1,node.clientHeight);
        const h=Math.max(3,dy*2.35,dx*1.65/ratio);
        const w=h*ratio;
        const cx=x+dx/2,cy=y+dy/2;
        chart.resize();
        chart.setOption({animation:false,geo:{map:"peran-world",silent:true,left:0,right:0,top:0,bottom:0,
          boundingCoords:[[cx-w/2,cy+h/2],[cx+w/2,cy-h/2]],
          itemStyle:{areaColor:"#34565c",borderColor:"#64868a",borderWidth:1}},
          series:[{type:"scatter",coordinateSystem:"geo",symbolSize:12,silent:true,label:{show:points.length<=4,position:"bottom",formatter:"{b}",color:"#fff",textBorderColor:"#152b33",textBorderWidth:3},labelLayout:{hideOverlap:true},
            itemStyle:{color:"#ff923f",opacity:1,borderColor:"#fff",borderWidth:2},data:points}]});
      }
      const observer=new ResizeObserver(paint);
      observer.observe(node);paint();
      dispose=()=>{observer.disconnect();chart.dispose();};
    }
    void draw().catch(()=>{if(!c.signal.aborted)set(t("mapNone18"));});
    return ()=>{c.abort();dispose();};
  },[locations,t]);
  return <><div className="map18" ref={host}/><small>{label}</small></>;
}
