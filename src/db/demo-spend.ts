import { demo, type Data } from "../app/spend.ts";

// Seed v1 has exactly one subcategory for each category.
const databaseRules: Map<string, string[]> = new Map([
  ["Hardware", ["Achats directs", "Hardware", "Fixations"]],
  ["Electronics", ["Achats directs", "Electronics", "Connectique"]],
  ["Machining", ["Achats directs", "Machining", "Tournage"]],
  ["Logistics", ["Achats indirects", "Logistics", "Transport"]],
  ["Services", ["Achats indirects", "Services", "Maintenance"]],
]);

// Strict comparison for demo v1 only. Never return unexpected database fields.
export function checkedDemo(rows: readonly Record<string, unknown>[]): Data {
  if (rows.length !== demo.length) throw Error("DEMO_SIZE");
  const remaining = new Set(demo);
  return rows.map(({ year, supplier, item, category, family, subcategory, cents, posts }) => {
    const expected = demo.find(line => line.year === year && line.item === item);
    if (!expected || !remaining.delete(expected) || expected.supplier !== supplier ||
        expected.category !== category || posts !== 4 || typeof cents !== "string" ||
        String(expected.cents) !== cents) throw Error("DEMO_MISMATCH");
    const path = databaseRules.get(category);
    if (!path || typeof family !== "string" || typeof subcategory !== "string" ||
        family !== path[0] || subcategory !== path[2]) throw Error("DEMO_PATH");
    return { year: expected.year, supplier, item: expected.item, category,
      path: [family, category, subcategory] as [string, string, string], cents: Number(cents) };
  });
}
