export type StatusRule={value:string;deleted:boolean;receipt?:'full'|'none'};
export function statusChoices(values:string[],saved:StatusRule[]=[]){
  const rules=new Map(saved.map(r=>[r.value.toUpperCase(),r]));
  for(const raw of values){
    const value=raw.trim().toUpperCase();
    if(!value||rules.has(value))continue;
    const token=value.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
    rules.set(value,{value,...(token==="RECUE - NON FACTUREE"?{receipt:"full" as const}:{}),deleted:["X","L","ANNULEE","ANNULE","CANCELLED","CANCELED","ANULADO","ANULADA"].includes(token)});
  }
  return [...rules.values()];
}