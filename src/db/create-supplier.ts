import {additionalPhones} from "./extra-phones.ts";
import type { TransactionSql } from "postgres";

export type SupplierInput = {code:string; name:string;phone?:string;extraPhones?:string[]};

// The same validation is used for preview and again on the server.
export function supplierInput(value: unknown): SupplierInput | null {
  if (!value || typeof value !== "object") return null;
  const {code, name, phone} = value as Partial<SupplierInput>;
  if (typeof code !== "string" || typeof name !== "string") return null;
  const clean = {code:code.trim(), name:name.trim()};
  const controls = /[\p{Cc}]/u;
  if (!clean.code || !clean.name || clean.code.length > 80 || clean.name.length > 200 ||
      controls.test(clean.code) || controls.test(clean.name)) return null;
  if(phone!==undefined&&(typeof phone!=="string"||phone.length>50||controls.test(phone)))return null;
  try{
    const extraPhones=additionalPhones((value as SupplierInput).extraPhones);
    return {...clean,...(phone?.trim()?{phone:phone.trim()}:{}),...(extraPhones?.length?{extraPhones}:{})};
  }catch{return null;}
}

// Call only after myOrganizations selected the authenticated role.
export async function createSupplier(tx: TransactionSql, org: string, input: unknown) {
  const clean = supplierInput(input);
  if (!clean) throw Error("INVALID_SUPPLIER");
  const extra=clean.extraPhones;
  const [created] = await tx`insert into peran.suppliers(organization_id,code,name${clean.phone?tx`,phone`:tx``}${extra?tx`,extra_phones`:tx``})
    values (${org},${clean.code},${clean.name}${clean.phone?tx`,${clean.phone}`:tx``}${extra?tx`,${JSON.stringify(extra)}::jsonb`:tx``})
    on conflict (organization_id,code) do nothing returning code`;
  if (!created) throw Error("DUPLICATE_SUPPLIER");
}
