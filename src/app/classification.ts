import type { Data } from "./spend";

export type Path = [string, string, string];
export type Rules = Map<string, Path>;

// Each input line belongs to exactly one branch. null is distinct from any user label.
export function explore(data: Data, rules: Rules, path: (string | null)[]) {
  const children = new Map<string | null, number>();
  const rows = data.filter(row => {
    const route = rules.get(row.category) ?? [null];
    if (!path.every((name, i) => route[i] === name)) return false;
    const next = route[path.length];
    if (next !== undefined) children.set(next, (children.get(next) ?? 0) + row.cents);
    return true;
  });
  return { rows, branches: [...children].sort((a, b) => b[1] - a[1]) };
}
