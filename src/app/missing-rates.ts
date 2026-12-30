type Pair={year:number;currency:string};
type Usage=Pair & {needsEur:boolean};

// Budget reporting converts through EUR only when the two currencies differ.
export function missingRates(usage:Usage[],rates:Pair[],target:string){
  const key=(r:Pair)=>r.year+"-"+r.currency;
  const known=new Set(rates.map(key));
  const eur=new Map<string,Pair>(),budget=new Map<string,Pair>();
  function add(list:Map<string,Pair>,pair:Pair){
    if(pair.currency!=="EUR"&&!known.has(key(pair)))list.set(key(pair),{year:pair.year,currency:pair.currency});
  }
  for(const row of usage){
    if(row.needsEur)add(eur,row);
    if(row.currency!==target){
      add(budget,row);
      add(budget,{currency:target,year:row.year});
    }
  }
  for(const id of eur.keys())budget.delete(id);
  return {eur:[...eur.values()],budget:[...budget.values()]};
}
