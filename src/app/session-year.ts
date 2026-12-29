export const periodStorage="peran.window.years";
export type Periods=Record<string,number|null>;

export function readPeriods():Periods{
  try {
    const data=JSON.parse(sessionStorage.getItem(periodStorage)??"{}");
    return Object.fromEntries(Object.entries(data).filter(([,v])=>v===null||
      typeof v==="number"&&Number.isInteger(v)&&v>=1000&&v<=9999)) as Periods;
  }catch{return {};}
}

export function windowYear(periods:Periods,key:string,currentYear:number){
  return Object.hasOwn(periods,key)?periods[key]??undefined:currentYear;
}
