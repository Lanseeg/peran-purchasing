import type {TransactionSql} from "postgres";

export const manualPrefix="spend:material:";
// ERP source keys are uppercase. Keep the two namespaces distinct even for SAP:100.
export const automaticPrefix=manualPrefix+"uncoded:";

// A line keeps its UUID when the ERP updates it. Lowercase avoids ERP source keys.
export const lineProfile=manualPrefix+"line:";
export const vendorPrefix=manualPrefix+"vendor:";
export const textPrefix=manualPrefix+"text:";
export type Proposal={org:string;profile:string;label:string;leaf:string};
export function classificationId(tx:TransactionSql){
  return tx`coalesce(i.subcategory_id,lr.subcategory_id,cr.subcategory_id,ar.subcategory_id,fr.subcategory_id)`;
}

// Each join matches at most one rule per organisation, source and group.
export function spendRules(tx:TransactionSql,proposal?:Proposal){
  // Rank only lines without a group. One winning rule, even for overlapping phrases.
  const candidates=tx`select organization_id,source_profile,source_label,subcategory_id,false proposed
    from peran.classification_rules where source_profile like 'spend:material:vendor:%'
      or source_profile like 'spend:material:text:%'
    ${proposal?tx`union all select ${proposal.org}::uuid,${proposal.profile}::text,${proposal.label}::text,${proposal.leaf}::uuid,true`:tx``}`;
  return tx`left join peran.classification_rules lr on lr.organization_id=l.organization_id
        and lr.source_profile=${lineProfile} and lr.source_label=l.id::text
      left join peran.classification_rules cr on cr.organization_id=l.organization_id
        and cr.source_profile=${manualPrefix}::text||l.source_key and cr.source_label=l.erp_fields->>'materialGroup'
      left join peran.classification_rules ar on ar.organization_id=l.organization_id
        and l.item_id is null and l.source_item is null
        and ar.source_profile=${automaticPrefix}::text||l.source_key and ar.source_label=l.erp_fields->>'materialGroup'
      left join (
        select distinct on (x.organization_id,x.id) x.organization_id,x.id,r.subcategory_id,r.proposed
          ${proposal?tx`,bool_or(not r.proposed) over(partition by x.organization_id,x.id) as previous`:tx``}
        from (${candidates}) r join peran.purchase_order_lines x on x.organization_id=r.organization_id
          and nullif(btrim(x.erp_fields->>'materialGroup'),'') is null and not x.is_deleted
          and r.source_profile in (${vendorPrefix}::text||x.source_key,${textPrefix}::text||x.source_key)
        join peran.purchase_orders po on po.organization_id=x.organization_id and po.id=x.order_id
        where case when r.source_profile=${vendorPrefix}::text||x.source_key then po.supplier_id::text=r.source_label
          else strpos(lower(x.description),r.source_label)>0 end
        order by x.organization_id,x.id,(r.source_profile=${textPrefix}::text||x.source_key) desc,
          length(r.source_label) desc,r.source_label
      ) fr on fr.organization_id=l.organization_id and fr.id=l.id`;
}
