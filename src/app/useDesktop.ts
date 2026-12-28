import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  change,
  fit,
  initialRect,
  supplierPair,
  type Gesture,
  type Rect,
  type Size,
} from "./geometry";
import { keys, type Module } from "./registry";

export type WindowId=Module|`${"supplier"|"item"|"spend"}:${number}`;
export function windowModule(id:WindowId):Module {
  if(id.startsWith("spend:"))return "spend";
  if(id.startsWith("item:"))return "item";
  return keys.find(key=>key===id)??"supplier";
}
type Positions = Partial<Record<WindowId, Rect>>;
// Uniquement la géométrie des modules connus. Aucune ligne d’achat.
const storageKey = "pp.desktop.v1";
function readPositions(): Positions {
  const result: Positions = {};
  if (typeof window === "undefined") return result;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    for (const key of keys) {
      const rect = saved?.[key];
      if (!rect) continue;
      const { left, top, width, height } = rect;
      if (
        [left, top, width, height].every(Number.isFinite) &&
        width > 0 &&
        height > 0
      ) {
        result[key] = { left, top, width, height };
      }
    }
  } catch {
    // Stockage inaccessible ou préférence corrompue.
  }
  return result;
}

type Drag = {
  pointer: number;
  key: WindowId;
  action: Gesture;
  x: number;
  y: number;
  rect: Rect;
};

export function useDesktop(active: boolean) {
  const main = useRef<HTMLElement>(null);
  const [area, setArea] = useState<Size>({ width: 0, height: 0 });
  const [positions, setPositions] = useState<Positions>(readPositions);
  const [stack, setStack] = useState<WindowId[]>(keys);
  const [full, setFull] = useState<WindowId | null>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    // Éviter les écritures synchrones à chaque mouvement.
    function save() {
      try {
        localStorage.setItem(storageKey, JSON.stringify(positions,["left","top","width","height",...keys]));
      } catch {
        // Le bureau reste utilisable si le navigateur refuse le stockage.
      }
    }
    const timer = window.setTimeout(save, 180);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [positions]);

  useEffect(() => {
    const element = main.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      drag.current = null;
      setArea({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [active]);
  const floating = area.width >= 680 && area.height >= 330;

  function focus(key: WindowId) {
    setStack((old) =>
      old[0] === key ? old : [key, ...old.filter((k) => k !== key)],
    );
    setFull((current) => (current === key ? current : null));
  }
  function reset() {
    setPositions({});
    setFull(null);
    setStack(keys);
  }
  function compare(source:WindowId,copy:WindowId){
    if(floating){
      const rect=positions[source]??initialRect(keys.indexOf(windowModule(source)),area);
      const [a,b]=supplierPair(rect,area);
      setPositions(old=>({...old,[source]:a,[copy]:b}));
    }
    setFull(null);
    setStack(old=>[copy,source,...old.filter(k=>k!==source&&k!==copy)]);
  }
  function forget(key:WindowId){
    if(!key.includes(":"))return;
    setStack(old=>old.filter(k=>k!==key));
    setPositions(old=>{const next={...old};delete next[key];return next;});
    setFull(old=>old===key?null:old);
  }
  function frame(key: WindowId) {
    const saved = positions[key];
    const rect = saved
      ? fit(saved, area)
      : initialRect(keys.indexOf(windowModule(key)), area);
    const maximized = full === key;
    const bounds = maximized ? { left: 0, top: 0, ...area } : rect;
    const style = floating
      ? { ...bounds, zIndex: stack.length - stack.indexOf(key) }
      : undefined;
    function apply(next: Rect) {
      setPositions((current) => ({ ...current, [key]: next }));
    }
    function toggle() {
      focus(key);
      setFull(maximized ? null : key);
    }
    // Souris, stylet et toucher utilisent la même suite d’événements.
    function handle(action: Gesture) {
      return {
        onPointerDown(e: PointerEvent<HTMLElement>) {
          if (
            !floating ||
            maximized ||
            !e.isPrimary ||
            e.button !== 0 ||
            drag.current
          )
            return;
          if (action === "move" && (e.target as HTMLElement).closest("button"))
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            pointer: e.pointerId,
            key,
            action,
            x: e.clientX,
            y: e.clientY,
            rect,
          };
        },
        onPointerMove(e: PointerEvent<HTMLElement>) {
          const start = drag.current;
          if (!start || start.pointer !== e.pointerId || start.key !== key)
            return;
          apply(
            change(
              start.rect,
              area,
              start.action,
              e.clientX - start.x,
              e.clientY - start.y,
            ),
          );
        },
        onLostPointerCapture(e: PointerEvent<HTMLElement>) {
          if (drag.current?.pointer === e.pointerId) drag.current = null;
        },
        onKeyDown(e: KeyboardEvent<HTMLElement>) {
          if (!floating || maximized || e.target !== e.currentTarget) return;
          const step = e.shiftKey ? 1 : 12;
          const dx =
            e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
          const dy =
            e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
          if (!dx && !dy) return;
          e.preventDefault();
          apply(change(rect, area, action, dx, dy));
        },
      };
    }
    return { style, maximized, toggle, handle };
  }
  return { main, frame, floating, focus, reset, compare, forget };
}
