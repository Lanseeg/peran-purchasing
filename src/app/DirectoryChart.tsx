import {useEffect,useRef} from "react";
import {init,use} from "echarts/core";
import {CanvasRenderer} from "echarts/renderers";
import {TreeChart} from "echarts/charts";
import {GraphicComponent,TooltipComponent} from "echarts/components";

use([CanvasRenderer,TreeChart,GraphicComponent,TooltipComponent]);
export type Branch={name:string;id?:string;children?:Branch[]};
type Props={root:Branch;pool?:boolean;visit?:(id:string)=>void};

export default function DirectoryChart({root,pool,visit}:Props){
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=host.current!;
    const chart=init(el);
    const paint=()=>{
      chart.resize();
      const css=getComputedStyle(el);
      const color=css.getPropertyValue("--text").trim(),accent=css.getPropertyValue("--orange").trim();
      const width=chart.getWidth(),height=chart.getHeight();
      if(!width)return;
      if(pool){
        const groups=root.children??[];
        const radius=Math.max(1,Math.min(width/(2*Math.max(1,groups.length)),height/2)-5);
        const graphic=groups.flatMap(({name,children=[]},i)=>{
          const cx=(i+.5)*width/groups.length,cy=height/2;
          const fill=["#ff923f","#42b7ad","#789ede"][i%3];
          // Equal-area member circles on concentric rings within each role.
          let rings=0;
          while(1+3*rings*(rings+1)<children.length)rings++;
          const r=Math.max(1,(radius-19)/(2*rings+1));
          let ring=0,start=0;
          return [
            {type:"circle",shape:{cx,cy,r:radius},style:{stroke:fill,fill:fill+"19"}},
            {type:"text",style:{x:cx,y:cy-radius+8,text:name+" · "+children.length,align:"center",fill:color,font:"bold 11px sans-serif"}},
            ...children.flatMap(member=>{
              const a=ring?start*Math.PI/(3*ring):0;
              const x=cx+2*r*ring*Math.cos(a),y=cy+4+2*r*ring*Math.sin(a);
              if(++start>=6*ring){start=0;ring++;}
              return [{type:"circle",shape:{cx:x,cy:y,r:r*.92},style:{fill},
                tooltip:{formatter:()=>member.name},onclick:()=>visit?.(member.name)},
                {type:"text",silent:true,style:{x,y,text:r>12?member.name.slice(0,2).toUpperCase():"",align:"center",verticalAlign:"middle",fill:"#171717"}}];
            })
          ];
        });
        chart.setOption({tooltip:{renderMode:"richText"},graphic},{notMerge:true});
        return;
      }
      const depth=(b:Branch):number=>1+Math.max(0,...(b.children??[]).map(depth));
      const card=Math.min(164,Math.max(62,width/depth(root)-16));
      const leaves=(b:Branch):number=>b.children?.reduce((a,c)=>a+leaves(c),0)||1;
      const extent=Math.max(height-40,leaves(root)*48);
      chart.setOption({animation:!matchMedia("(prefers-reduced-motion: reduce)").matches,
        tooltip:{renderMode:"richText",formatter:(p:{name:string})=>p.name},
        series:[{type:"tree",data:[root],top:(height-extent)/2,height:extent,left:card/2+6,right:card/2+6,
          symbol:"roundRect",symbolSize:[card,35],roam:true,expandAndCollapse:false,initialTreeDepth:-1,
          itemStyle:{color:css.getPropertyValue("--panel").trim(),borderColor:accent,borderWidth:1},
          label:{position:"inside",color,width:card-12,overflow:"truncate",fontSize:12},
          lineStyle:{color:accent,opacity:.6},animationDuration:350}]},{notMerge:true});
    };
    chart.on("click",p=>{const id=(p.data as Branch)?.id;if(id)visit?.(id);});
    const observer=new ResizeObserver(paint);observer.observe(el);
    return ()=>{observer.disconnect();chart.dispose();};
  },[root,pool,visit]);
  return <div ref={host} aria-label={root.name} style={{width:"100%",height:pool?"clamp(150px,27vw,260px)":340,minHeight:pool?150:300}}/>;
}
