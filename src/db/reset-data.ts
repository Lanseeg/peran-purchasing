import type {TransactionSql} from "postgres";

import {lineProfile} from "./spend-rules.ts";
// Fixed dependency order. Only server-owned transactions may run this operation.
const purchases = [
  "tree_undo","import_changes","import_issues","import_journal","import_runs",
  "item_matches","open_positions","goods_receipts","purchase_order_lines","purchase_orders"
];
const catalog = [
  "item_documents","technical_qualifications","technical_documents",
  "supplier_reviews","supplier_contacts","supplier_locations","supplier_erp",
  "sourcing_terms","supplier_items","supplier_sites","erp_links",
  "favorite_items","favorite_suppliers","classification_rules","items","suppliers",
  "group_destinations","subcategories","categories","families","import_profiles","sites"
];

export async function resetData(tx:TransactionSql,actor:string,org:string,name:string,scope:unknown){
  if(typeof org!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(org)||
     org==="dd08d32b-78fb-4666-a68d-5b63a633c701"||typeof name!=="string"||
     (scope!=="purchases"&&scope!=="catalog"))throw Error("DENIED");
  const [access]=await tx`select o.name from peran.organizations o join peran.memberships m
    on m.organization_id=o.id where o.id=${org} and m.user_id=${actor} and m.active and m.role='admin'
    for update of o,m`;
  if(!access||name!==access.name)throw Error("DENIED");
  if(scope==="purchases")await tx`delete from peran.classification_rules where organization_id=${org} and source_profile=${lineProfile}`;
  for(const table of scope==="catalog"?[...purchases,...catalog]:purchases){
    await tx`delete from peran.${tx(table)} where organization_id=${org}`;
  }
  return {reset:true};
}
