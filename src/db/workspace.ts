import { directory, type Filter } from "./supplier-directory.ts";
import type { TransactionSql } from "postgres";

type Entry = {code:string; name:string};
export type Overview = {
  id: string;
  supplier: Awaited<ReturnType<typeof directory>>; item: Entry[]; families: Entry[];
  counts: Record<"supplier" | "item" | "families" | "orders" | "lines",number>;
  totals: {currency:string; amount:string}[];
};

// Only after myOrganizations has assumed the authenticated role in this transaction.
// Reject missing membership even for an empty organization.
export async function overview(tx: TransactionSql, id: string, filter?: Filter): Promise<Overview> {
  const [counts] = await tx<Overview["counts"][]>`
    select
      (select count(*)::int from peran.suppliers where organization_id=m.organization_id and not archived) supplier,
      (select count(*)::int from peran.items where organization_id=m.organization_id) item,
      (select count(*)::int from peran.families where organization_id=m.organization_id) families,
      (select count(distinct order_id)::int from peran.purchase_order_lines
        where organization_id=m.organization_id and not is_deleted) orders,
      (select count(*)::int from peran.purchase_order_lines
        where organization_id=m.organization_id and not is_deleted) lines
    from peran.memberships m
    where m.user_id=auth.uid() and m.active and m.organization_id=${id}`;
  if (!counts) throw Error("DENIED");
  const totals = await tx<Overview["totals"]>`
    select o.currency,sum(l.net_amount)::text amount
    from peran.purchase_orders o join peran.purchase_order_lines l
      on l.organization_id=o.organization_id and l.order_id=o.id
    where o.organization_id=${id} and not l.is_deleted
    group by o.currency order by o.currency`;
  const supplier = await directory(tx,id,filter);
  const item = await tx<Entry[]>`select code,name from peran.items
    where organization_id=${id} order by code limit 50`;
  const families = await tx<Entry[]>`select name,''::text code from peran.families
    where organization_id=${id} order by name limit 50`;
  return {id,counts,totals,supplier,item,families};
}
