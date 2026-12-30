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
export function readAxis(key:string):SpendAxis{
  try {
    const saved=localStorage.getItem(key);
    return spendAxes.find(option=>option===saved)??"family";
  }catch{return "family";}
}
export function rememberAxis(key:string,axis:SpendAxis){
  try{localStorage.setItem(key,axis);}catch{/* Private browsing. */}
}
