// Toutes les coordonnées sont en pixels, relativement à la zone <main>.
export type Size = { width: number; height: number };
export type Rect = Size & { left: number; top: number };
export type Gesture = "move" | "resize";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// Si le bureau rétrécit, ses dimensions priment sur la taille minimale.
export function fit(rect: Rect, area: Size): Rect {
  const width = clamp(rect.width, 320, area.width);
  const height = clamp(rect.height, 220, area.height);
  return {
    width,
    height,
    left: clamp(rect.left, 0, area.width - width),
    top: clamp(rect.top, 0, area.height - height),
  };
}

export function initialRect(index: number, area: Size): Rect {
  const gap = 16;
  const width = Math.min(640, (area.width - 3 * gap) / 2);
  const top = index < 2 ? gap : 48;
  return fit(
    {
      left:
        index === 0
          ? gap
          : index === 1
            ? area.width - gap - width
            : area.width / 4,
      top,
      width,
      height: Math.min(area.height - top * 2, index === 0 ? 640 : 530),
    },
    area,
  );
}

// Le coin supérieur gauche reste fixe pendant le redimensionnement.
export function change(
  rect: Rect,
  area: Size,
  action: Gesture,
  dx: number,
  dy: number,
) {
  if (action === "move") {
    return fit({ ...rect, left: rect.left + dx, top: rect.top + dy }, area);
  }
  return fit(
    {
      ...rect,
      width: Math.min(rect.width + dx, area.width - rect.left),
      height: Math.min(rect.height + dy, area.height - rect.top),
    },
    area,
  );
}

// Keep the source on its own side when the desktop has room for two cards.
export function supplierPair(source:Rect,area:Size):[Rect,Rect] {
  const gap=12;
  const width=Math.floor((area.width-3*gap)/2);
  const height=area.height-2*gap;
  const left=fit({left:gap,top:gap,width,height},area);
  const right={...left,left:area.width-gap-left.width};
  return source.left+source.width/2<=area.width/2?[left,right]:[right,left];
}
