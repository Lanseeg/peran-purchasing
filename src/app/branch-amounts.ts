import type {Footprint} from "../db/footprint";
type Totals={native:Map<string,number>;eur:number|null;budget:number|null};

// Roll up all three valuation bases before choosing one for the entire branch.
// A missing rate must never silently remove purchases or mix currencies.
export function branchAmounts(rows:Footprint[],nodes:Map<string,{parent:string|null}>,source:string,currency:string){
  const sums=new Map<string,Totals>();
  for(const r of rows){
    if(r.kind!=="branch"||!r.money||(source&&r.source!==source))continue;
    let id:string|null=r.leaf;
    while(id){
      let sum=sums.get(id);
      if(!sum){sum={native:new Map(),eur:0,budget:0};sums.set(id,sum);}
      for(const value of r.money){
        sum.native.set(value.iso,(sum.native.get(value.iso)??0)+value.amount);
        sum.eur=sum.eur===null||value.eur===null?null:sum.eur+value.eur;
        sum.budget=sum.budget===null||value.budget===null?null:sum.budget+value.budget;
      }
      id=nodes.get(id)?.parent??null;
    }
  }
  return (id:string)=>{
    const sum=sums.get(id);
    const exported=currency==="EUR"&&sum?.eur!=null;
    const value=!sum?0:exported?sum.eur:sum.budget;
    const amounts=value===null&&sum?Array.from(sum.native.entries()):[[currency,value??0] as const];
    return {amounts,warning:value===null?"rateGap":currency==="EUR"&&sum&&!exported?"spIncomplete":undefined};
  };
}
