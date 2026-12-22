export type Part={label:string;value:number;index:number};
export function classify(parts:Part[]){
  const sorted=parts.filter(p=>p.value>0).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label));
  const sum=sorted.reduce((n,p)=>n+p.value,0);
  let running=0;
  return sorted.map(p=>{
    // A row that crosses a threshold completes the current class.
    const band=running<sum*.8?"A":running<sum*.95?"B":"C";
    running+=p.value;
    return {...p,band,share:100*p.value/sum,cumulative:100*running/sum};
  });
}
