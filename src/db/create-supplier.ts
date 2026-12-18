import type { TransactionSql } from "postgres";

export type SupplierInput = {code:string; name:string};

// The same validation is used for preview and again on the server.
export function supplierInput(value: unknown): SupplierInput | null {
  if (!value || typeof value !== "object") return null;
  const {code, name} = value as Partial<SupplierInput>;
  if (typeof code !== "string" || typeof name !== "string") return null;
  const clean = {code:code.trim(), name:name.trim()};
  const controls = /[\p{Cc}]/u;
  if (!clean.code || !clean.name || clean.code.length > 80 || clean.name.length > 200 ||
      controls.test(clean.code) || controls.test(clean.name)) return null;
  return clean;
}

// Call only after myOrganizations selected the authenticated role.
export async function createSupplier(tx: TransactionSql, org: string, input: unknown) {
  const clean = supplierInput(input);
  if (!clean) throw Error("INVALID_SUPPLIER");
  const [created] = await tx`insert into peran.suppliers(organization_id,code,name)
    values (${org},${clean.code},${clean.name})
    on conflict (organization_id,code) do nothing returning code`;
  if (!created) throw Error("DUPLICATE_SUPPLIER");
}
