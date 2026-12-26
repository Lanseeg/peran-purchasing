// Perspective projection of a regular grid. Time is in seconds, one cycle lasts 8 s.
export function drawWave(ctx:CanvasRenderingContext2D,w:number,h:number,time:number,light=false){
  ctx.clearRect(0,0,w,h);
  const phase=time*Math.PI/4;
  const step=Math.max(19,w/18);
  const rows=Math.min(36,Math.max(20,Math.round(h/5)));
  const radius=Math.min(step*.113,h*.029);
  const ink=light?"#b64b00":"#ff8b38";
  const crest=light?"#e76a0b":"#ffb465";
  for(let row=rows;row>=0;row--){
    const z=4.4*row/rows;
    const scale=1/(1+z);
    const spacing=step*scale;
    const half=Math.ceil(w/(2*spacing));
    const offset=.22*Math.sin(phase+z);
    for(let col=-half;col<=half;col++){
      const x=col+offset;
      const px=w*.5+x*spacing;
      const swell=.56*Math.sin(.33*x+2.35*z-phase*2)
        +.29*Math.sin(.16*x-3.1*z+phase)+.15*Math.sin(.6*x+z+phase*3);
      const py=h*(.055+scale*(.72+.185*swell));
      const r=radius*scale*(1+.14*Math.cos(.53*x-2*z+phase));
      const edge=Math.min(1,Math.max(0,Math.min(px,w-px)/(w*.095)));
      if(!edge)continue;
      ctx.globalAlpha=(.42+.55*scale)*edge*(1-.82*(row/rows)**7);
      ctx.fillStyle=swell<-.33?crest:ink;
      ctx.beginPath();
      ctx.arc(px,py,r,0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.globalAlpha=1;
}
