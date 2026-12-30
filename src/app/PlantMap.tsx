import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {useEffect,useRef} from "react";
import {useTranslation} from "react-i18next";

type Point={tone?:string;name:string;label:string;amount:number;latitude?:number;longitude?:number;index:number};
export default function PlantMap({sites,visit}:{sites:Point[];visit:(i:number)=>void}){
  const host=useRef<HTMLDivElement>(null);
  const {t}=useTranslation();
  const missing=sites.filter(p=>p.latitude==null||p.longitude==null);
  const key=JSON.stringify(sites);
  const click=useRef(visit);
  useEffect(()=>{click.current=visit;});
  useEffect(()=>{
    if(!host.current)return;
    const points:Point[]=JSON.parse(key);
    const map=L.map(host.current!,{scrollWheelZoom:false}).setView([25,0],2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const bounds=L.latLngBounds([]);
    const max=Math.max(1,...points.map(p=>Math.abs(p.amount)));
    for(const p of points.sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount))){
      if(p.latitude==null||p.longitude==null)continue;
      const pos=L.latLng(p.latitude,p.longitude);
      bounds.extend(pos);
      const text=document.createElement("span");
      text.textContent=p.name+" · "+p.label;
      L.circleMarker(pos,{radius:Math.max(5,38*Math.sqrt(Math.abs(p.amount)/max)),weight:2,
        color:p.tone??(p.amount<0?"#166c91":"#b84708"),fillColor:p.tone??(p.amount<0?"#56badc":"#ff8b38"),fillOpacity:.65})
        .bindTooltip(text,{permanent:true,direction:"top"}).on("click",()=>click.current(p.index)).addTo(map);
    }
    const resize=new ResizeObserver(()=>{
      map.invalidateSize();
      if(bounds.isValid())map.fitBounds(bounds,{padding:[85,55],maxZoom:12});
    });
    resize.observe(host.current!);
    return ()=>{resize.disconnect();map.remove();};
  },[key]);
  return <div>{missing.length<sites.length&&<div className="plant-map" ref={host}/>}
    {missing.length>0&&<small>{t("noPlantPoint")} · {missing.map(s=>s.name).join(", ")}</small>}</div>;
}
