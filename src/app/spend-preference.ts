const analyses=["home","monthly","annual","abc","erp","kr","compare","ppv","sites"] as const;
export type SpendAnalysis=typeof analyses[number];

export function readAnalysis(key:string):SpendAnalysis{
  try {
    const saved=localStorage.getItem(key);
    return analyses.find(option=>option===saved)??"home";
  } catch {return "home";}
}

export function rememberAnalysis(key:string,analysis:SpendAnalysis){
  try {localStorage.setItem(key,analysis);} catch { /* Storage may be disabled. */ }
}

export const spendAxes=["family","category","supplier","item","plants"] as const;
export type SpendAxis=typeof spendAxes[number];
const timeAxes=["total","family","category","plants"] as const;
const choices={home:spendAxes,abc:spendAxes,sites:spendAxes,monthly:timeAxes,annual:timeAxes,ppv:["total","plants"]} as const;
export type Groupings={[K in keyof typeof choices]:(typeof choices)[K][number]};

function storageKey(key:string,view:keyof Groupings){
  // Keep the original breakdown key for existing profiles.
  return view==="home"?key:key+"."+view;
}
export function readGroupings(key:string):Groupings{
  const result:Groupings={home:"family",abc:"family",sites:"plants",monthly:"total",annual:"total",ppv:"total"};
  function restore<K extends keyof Groupings>(view:K){
    const value=localStorage.getItem(storageKey(key,view));
    const valid=choices[view].find(v=>v===value);
    if(valid)result[view]=valid as Groupings[K];
  }
  try{for(const view of Object.keys(choices) as (keyof Groupings)[])restore(view);}
  catch{/* Storage may be disabled. */}
  return result;
}
export function rememberGrouping<K extends keyof Groupings>(key:string,view:K,value:Groupings[K]){
  try{localStorage.setItem(storageKey(key,view),value);}catch{/* Private browsing. */}
}
