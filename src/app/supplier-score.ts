const points:Record<string,number>={A:100,B:75,C:50,D:0};

export function score(grades:string) {
  return grades.includes("-") ? null : Math.round([...grades].reduce((n,g)=>n+points[g],0)/grades.length);
}
