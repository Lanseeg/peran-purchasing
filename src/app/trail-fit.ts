// Reserve the current step, then keep the longest suffix that fits beside the menu.
export function hiddenSteps(widths:number[],available:number,menu:number){
  let remaining=widths.reduce((sum,n)=>sum+n,0);
  if(remaining<=available)return 0;
  let cut=0;
  while(cut<widths.length-1 && remaining+menu>available)remaining-=widths[cut++];
  return cut;
}
