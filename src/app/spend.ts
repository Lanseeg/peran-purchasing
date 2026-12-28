import {demoLines} from "./demo-catalog.ts";
export type Line = Readonly<{
  supplier: string;
  item: string;
  category: string;
  path?: [string, string, string];
  year: number;
  month?: number;
  cents: number;
}>;
export type Data = readonly Line[];
const names = [
  ["supplier", "fournisseur"],
  ["item", "article", "reference"],
  ["category", "famille", "categorie"],
  ["year", "annee"],
  ["amount", "montant", "montant eur", "amount eur"],
];
export function parseRows(rows: unknown[][]): Data {
  const [header, ...body] = rows;
  if (!header || !body.length || body.length > 20000) throw Error("size");
  const clean = header.map((x) =>
    String(x)
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, ""),
  );
  const indexes = names.map((group) => {
    const hits = clean
      .map((x, i) => (group.includes(x) ? i : -1))
      .filter((i) => i >= 0);
    if (hits.length !== 1) throw Error("headers");
    return hits[0];
  });
  let gross = 0;
  return Object.freeze(
    body.map((row, i) => {
      const [supplier, item, category, date, amount] = indexes.map((j) =>
        String(row[j] ?? "").trim(),
      );
      const raw = amount
        .replace(
          /([0-9])(?:[ \u00a0\u202f])(?=\d{3}(?:[ \u00a0\u202f.,]|$))/g,
          "$1",
        )
        .replace(",", ".");
      const cents = Math.round(Number(raw) * 100);
      gross += Math.abs(cents);
      if (
        row.length !== header.length ||
        ![supplier, item, category].every((v) => v && v.length <= 120) ||
        !/^\d{4}$/.test(date) ||
        !/^\d+(\.\d{1,2})?$/.test(raw) ||
        !Number.isSafeInteger(gross) ||
        gross > 1e14
      )
        throw Error(String(i + 2));
      return Object.freeze({
        supplier,
        item,
        category,
        year: Number(date),
        cents,
      });
    }),
  );
}
export function group(data: Data, key: keyof Omit<Line, "cents">) {
  const totals = new Map<string, number>();
  for (const line of data) {
    const k = String(line[key]);
    totals.set(k, (totals.get(k) ?? 0) + line.cents);
  }
  return Array.from(totals).sort(([a, x], [b, y]) =>
    key === "year" ? Number(a) - Number(b) : y - x,
  );
}
export const total = (data: Data) =>
  data.reduce((acc, row) => acc + row.cents, 0);
export const demo: Data = demoLines;
