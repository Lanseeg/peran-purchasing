import type { TransactionSql } from "postgres";
import { mergeLine, type LineSnapshot } from "./order-lines.mts";

// Server-side primitive for the future validation workflow. The caller must authorize
// the actor, validate the batch and finalize the run in the SAME transaction.
// Never expose this primitive as a public write endpoint.
export async function auditLine(tx: TransactionSql, runId: string, sheetRow: number, row: LineSnapshot) {
  const org = row.organizationId;
  const [run] = await tx`
    select id from peran.import_runs where organization_id=${org} and id=${runId}
      and source_key=${row.sourceKey} and source_as_of=${row.sourceAsOf}
      and status='preview' for update`;
  if (!run) throw new Error("INVALID_IMPORT_RUN");
  // Serialize writers even when the line does not exist yet.
  const [order] = await tx`select id from peran.purchase_orders
    where organization_id=${org} and id=${row.orderId} and source_key=${row.sourceKey} for update`;
  if (!order) throw new Error("INVALID_IMPORT_ORDER");
  // Keep the JSON as text in transit to avoid rounding large decimals in JavaScript.
  const [before] = await tx`select to_jsonb(l)::text as snapshot from peran.purchase_order_lines l
    where organization_id=${org} and order_id=${row.orderId} and line_no=${row.lineNo} for update`;
  const result = await mergeLine(tx, row);
  if (result !== "applied") return result;
  await tx`insert into peran.import_changes
    (organization_id,source_key,run_id,line_id,sheet_row,before_state,after_state)
    select organization_id,source_key,${runId},id,${sheetRow},${before?.snapshot ?? null}::text::jsonb,to_jsonb(l)
    from peran.purchase_order_lines l
    where organization_id=${org} and order_id=${row.orderId} and line_no=${row.lineNo}`;
  return before ? "updated" : "created";
}
