export type HistoryRow={month:string;currency:string;amount:string;orders:number;lines:number};
export type Period="month"|"quarter"|"year";

// A PO has one order date. Counts for disjoint months can therefore be added.
export function periods(history:HistoryRow[],currency:string,period:Period){
  const step={month:1,quarter:3,year:12}[period];
  const buckets=new Map<number,{amount:number;orders:number;lines:number}>();
  for(const row of history){
    if(row.currency!==currency)continue;
    const [year,month]=row.month.split("-").map(Number);
    const start=year*12+Math.floor((month-1)/step)*step;
    const bucket=buckets.get(start)??{amount:0,orders:0,lines:0};
    bucket.amount+=Number(row.amount);
    bucket.orders+=row.orders;
    bucket.lines+=row.lines;
    buckets.set(start,bucket);
  }
  const keys=[...buckets.keys()].sort((a,b)=>a-b);
  if(!keys.length)return [];
  const first=keys[0],last=keys[keys.length-1];
  // Bound expansion for malformed or unusually distant ERP dates.
  const range=(last-first)/step>2400?keys:Array.from({length:1+(last-first)/step},(_,i)=>first+step*i);
  return range.map(key=>({year:Math.floor(key/12),month:key%12+1,
    ...(buckets.get(key)??{amount:0,orders:0,lines:0})}));
}

// A trailing average needs three consecutive months, including zero-spend months.
export function rollingSpend(months:ReturnType<typeof periods>,i:number) {
  if(i<2)return;
  const a=months[i-2],b=months[i-1],c=months[i];
  if((c.year-a.year)*12+c.month-a.month!==2)return;
  return (a.amount+b.amount+c.amount)/3;
}

export type CategoryMonth=Pick<HistoryRow,"month"|"currency"|"amount">&{category:string};

export function categorySeries(data:CategoryMonth[],history:HistoryRow[],currency:string,period:Period){
  const axis=periods(history,currency,period);
  const step={month:1,quarter:3,year:12}[period];
  const positions=new Map(axis.map((r,i)=>[r.year*12+r.month-1,i]));
  const series=new Map<string,number[]>();
  for(const row of data){
    if(row.currency!==currency)continue;
    const [year,month]=row.month.split("-").map(Number);
    const pos=positions.get(year*12+Math.floor((month-1)/step)*step);
    if(pos===undefined)continue;
    const values=series.get(row.category)??Array<number>(axis.length).fill(0);
    values[pos]+=Number(row.amount);
    series.set(row.category,values);
  }
  return Array.from(series,([id,values])=>({id,values,total:values.reduce((sum,n)=>sum+n,0)}))
    .sort((a,b)=>b.total-a.total||a.id.localeCompare(b.id));
}
