export type Supply = {
  item:string|null; name:string; category:string|null; label:string;
  supplier:string; vendor:string; archived:boolean; amount:number;
};
export type Level="item"|"category";
export type Position="leverage"|"strategic"|"routine"|"bottleneck";
export type Bucket={
  id:string; name:string; amount:number; lead:string; vendor:string; archived:boolean;
  concentration:number; sources:number;
};
export type Scenario={impact?:boolean;risk?:boolean};
export type Portfolio=ReturnType<typeof aggregate>;

// Net orders by supplier first. One supplier with many lines counts once.
export function aggregate(rows:Supply[],level:Level,category?:string){
  const groups=new Map<string,{name:string;vendors:Map<string,Supply>}>();
  let missing=0,excluded=0;
  for(const row of rows){
    if(category!==undefined && row.category!==category) continue;
    const id=row[level];
    if(!id){missing+=row.amount;continue;}
    const name=level==="item"?row.name:row.label;
    if(!groups.has(id)) groups.set(id,{name,vendors:new Map()});
    const vendors=groups.get(id)!.vendors;
    vendors.set(row.supplier,{...row,amount:(vendors.get(row.supplier)?.amount??0)+row.amount});
  }
  const buckets:Bucket[]=[];
  for(const [id,{name,vendors}] of groups){
    const all=[...vendors.values()];
    const amount=all.reduce((total,row)=>total+row.amount,0);
    if(amount<=0){excluded++;continue;}
    const positive=all.filter(row=>row.amount>0).sort((a,b)=>b.amount-a.amount||a.supplier.localeCompare(b.supplier));
    const top=positive[0];
    const base=positive.reduce((total,row)=>total+row.amount,0);
    buckets.push({id,name,amount,lead:top.supplier,vendor:top.vendor,archived:top.archived,
      concentration:100*top.amount/base,sources:positive.length});
  }
  buckets.sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id));
  return {buckets,missing,excluded,total:buckets.reduce((sum,row)=>sum+row.amount,0)};
}
export function place(portfolio:Portfolio,impactLimit:number,riskLimit:number,changes:Map<string,Scenario>){
  let cumulative=0,prior=-1,high=false;
  return portfolio.buckets.map(row=>{
    // Keep ties together. Include the group crossing the cumulative threshold.
    if(prior!==row.amount) high=cumulative*100<portfolio.total*impactLimit;
    prior=row.amount;
    cumulative+=row.amount;
    const manual=changes.get(row.id);
    const impact=manual?.impact??high;
    const risk=manual?.risk??(row.concentration>=riskLimit);
    const position:Position=impact?(risk?"strategic":"leverage"):(risk?"bottleneck":"routine");
    return {...row,share:100*row.amount/portfolio.total,impact,risk,position};
  });
}
