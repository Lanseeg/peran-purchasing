// Profile keys are internal field names. Values are labels confirmed by the buyer.
const normalize = (value: string) => value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();

export function matchColumns(headers: string[], mapping: Record<string, string>) {
  const names = headers.map(normalize);
  const fields = Object.entries(mapping);
  if (!fields.length) throw new Error("EMPTY_MAPPING");
  const matches = fields.map(([field, label]) => {
    const key = normalize(label);
    const index = names.indexOf(key);
    if (!key || index < 0) throw new Error("MISSING_COLUMN:" + field);
    if (names.lastIndexOf(key) !== index) throw new Error("AMBIGUOUS_COLUMN:" + field);
    return [field, index] as const;
  });
  if (new Set(matches.map(([, i]) => i)).size !== matches.length) throw new Error("COLUMN_REUSED");
  return Object.fromEntries(matches);
}

// One dataset, one ERP client, one validated report at order-line granularity.
// Never collapse receipts or schedule lines through this helper.
export function classifyRows<T extends {sheetRow: number; orderNumber: string; lineNo: number}>(
  rows: T[], signature: (row: T) => string,
) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.orderNumber.trim() || !Number.isSafeInteger(row.lineNo) || row.lineNo <= 0)
      throw new Error("INVALID_ORDER_KEY");
    const id = JSON.stringify([row.orderNumber.trim(), row.lineNo]);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  const accepted: T[] = [], duplicate: number[] = [], conflict: number[] = [];
  for (const group of groups.values()) {
    if (new Set(group.map(signature)).size !== 1) {
      for (const row of group) conflict.push(row.sheetRow);
    } else {
      accepted.push(group[0]);
      for (const row of group.slice(1)) duplicate.push(row.sheetRow);
    }
  }
  return { accepted, duplicate, conflict };
}
