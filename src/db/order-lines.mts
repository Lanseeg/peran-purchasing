import type { TransactionSql } from "postgres";

// Full, validated ERP snapshot only. The optional internal item match is managed separately.
// Caller must authorize the organization and validate the order header before starting.
export type LineSnapshot = {
  organizationId: string; sourceKey: string; orderId: string; lineNo: number;
  siteId: string; sourceItem: string | null; description: string | null;
  quantity: string; orderUnit: string; netAmount: string;
  price: { value: string; per: number; unit: string } | null;
  isDeleted: boolean; sourceAsOf: string;
};

export async function mergeLine(tx: TransactionSql, row: LineSnapshot) {
  const values = {
    organization_id: row.organizationId, source_key: row.sourceKey,
    order_id: row.orderId, line_no: row.lineNo, site_id: row.siteId,
    source_item: row.sourceItem, description: row.description,
    quantity: row.quantity, order_unit: row.orderUnit, net_amount: row.netAmount,
    net_price: row.price?.value ?? null, price_unit: row.price?.per ?? null,
    price_uom: row.price?.unit ?? null, is_deleted: row.isDeleted,
    source_as_of: row.sourceAsOf,
  };
  const changed = await tx`
    insert into peran.purchase_order_lines ${tx(values)}
    on conflict (organization_id, order_id, line_no) do update set
      quantity = excluded.quantity, order_unit = excluded.order_unit,
      net_price = excluded.net_price, price_unit = excluded.price_unit,
      price_uom = excluded.price_uom, net_amount = excluded.net_amount,
      is_deleted = excluded.is_deleted, source_as_of = excluded.source_as_of
    where excluded.source_as_of > purchase_order_lines.source_as_of
      and excluded.source_key = purchase_order_lines.source_key
      and excluded.site_id = purchase_order_lines.site_id
      and excluded.source_item is not distinct from purchase_order_lines.source_item
      and excluded.description is not distinct from purchase_order_lines.description
    returning id`;
  if (changed.length) return "applied";
  // A concurrent write cannot change this row while the transaction holds its lock.
  const [state] = await tx`
    select source_as_of > ${row.sourceAsOf} as stale,
      source_as_of = ${row.sourceAsOf} and source_key = ${row.sourceKey}
      and site_id = ${row.siteId} and source_item is not distinct from ${row.sourceItem}
      and description is not distinct from ${row.description}
      and quantity = ${row.quantity} and order_unit = ${row.orderUnit}
      and net_amount = ${row.netAmount} and is_deleted = ${row.isDeleted}
      and net_price is not distinct from ${values.net_price}
      and price_unit is not distinct from ${values.price_unit}
      and price_uom is not distinct from ${values.price_uom} as identical
    from peran.purchase_order_lines where organization_id = ${row.organizationId}
      and order_id = ${row.orderId} and line_no = ${row.lineNo}`;
  if (state.stale) return "stale";
  if (state.identical) return "unchanged";
  throw new Error("ORDER_LINE_REVIEW_REQUIRED");
}
