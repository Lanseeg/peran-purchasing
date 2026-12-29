const analyses=["home","monthly","annual","abc","erp","kr","compare","ppv","sites"] as const;
export type SpendAnalysis=typeof analyses[number];

export function readAnalysis(key:string):SpendAnalysis{
  try {
    const saved=localStorage.getItem(key);
    return analyses.find(option=>option===saved)??"monthly";
  } catch {return "monthly";}
}

export function rememberAnalysis(key:string,analysis:SpendAnalysis){
  try {localStorage.setItem(key,analysis);} catch { /* Storage may be disabled. */ }
}
