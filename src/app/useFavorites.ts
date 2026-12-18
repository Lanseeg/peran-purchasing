import { useState } from "react";
import { useDemoSource } from "./DemoSource";
import { type Data } from "./spend";

type Kind = "supplier" | "item";
type Lists = Partial<Record<Kind, Set<string>>>;

// An import lives only as long as its dataset. Never persist imported labels.
const session = new WeakMap<Data, Lists>();

function read(data: Data, kind: Kind, base: Data) {
  const cached = session.get(data)?.[kind];
  if (cached) return cached;
  if (data === base) {
    try {
      const names: unknown = JSON.parse(localStorage.getItem("pp.favorites.v1." + kind) ?? "[]");
      if (Array.isArray(names)) {
        const valid = new Set(base.map(row => row[kind]));
        return new Set<string>(names.filter(name => valid.has(name)));
      }
    } catch {
      // Storage can be disabled or contain an invalid value.
    }
  }
  return new Set<string>();
}

// The desktop remounts each directory when the active dataset changes.
export function useFavorites(data: Data, kind: Kind) {
  const base = useDemoSource();
  const [favorites, setFavorites] = useState(() => read(data, kind, base));

  function toggle(name: string) {
    const next = new Set(favorites);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setFavorites(next);
    session.set(data, { ...session.get(data), [kind]: next });
    if (data === base) {
      try {
        localStorage.setItem("pp.favorites.v1." + kind, JSON.stringify([...next]));
      } catch {
        // The in-memory selection still works.
      }
    }
  }
  return { favorites, toggle };
}
