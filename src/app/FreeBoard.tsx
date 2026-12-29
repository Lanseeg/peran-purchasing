type Point={x:number;y:number};
type Positions=Map<string,Point>;

// Start from the user's current layout, including its zoom and collapsed branches.
export function capturePositions(canvas:HTMLElement|null,zoom:number,positions:Positions){
  const list=canvas?.querySelector(":scope > ul");
  if(!list)return;
  const root=list.getBoundingClientRect();
  for(const card of list.querySelectorAll<HTMLElement>("[data-branch]")){
    const id=card.dataset.branch!;
    if(positions.has(id))continue;
    const rect=card.getBoundingClientRect();
    positions.set(id,{x:Math.max(0,(rect.left-root.left)/zoom),y:Math.max(0,(rect.top-root.top)/zoom)});
  }
}
