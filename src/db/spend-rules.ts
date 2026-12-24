import type {TransactionSql} from "postgres";

export const manualPrefix="spend:material:";
// ERP source keys are uppercase. Keep the two namespaces distinct even for SAP:100.
export const automaticPrefix=manualPrefix+"uncoded:";

// Each join matches at most one rule per organisation, source and group.
export function spendRules(tx:TransactionSql){
  return tx`left join peran.classification_rules cr on cr.organization_id=l.organization_id
        and cr.source_profile=${manualPrefix}::text||l.source_key and cr.source_label=l.erp_fields->>'materialGroup'
      left join peran.classification_rules ar on ar.organization_id=l.organization_id
        and l.item_id is null and l.source_item is null
        and ar.source_profile=${automaticPrefix}::text||l.source_key and ar.source_label=l.erp_fields->>'materialGroup'`;
}
