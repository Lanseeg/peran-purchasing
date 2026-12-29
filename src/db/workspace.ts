import { itemDirectory, type ItemFilter } from "./items.ts";
import { segments, type Segment } from "./segments.ts";
import { directory, type Filter } from "./supplier-directory.ts";
import type { TransactionSql } from "postgres";

export type Overview = {
  id: string;
  plants:{id:string;code:string;name:string;archived:boolean}[];
  years: number[];
  supplier: Awaited<ReturnType<typeof directory>>; item: Awaited<ReturnType<typeof itemDirectory>>; families: Segment[];
  counts: Record<"supplier" | "item" | "families" | "orders" | "lines",number>;
  totals: {currency:string; amount:string}[];
};

// Only after myOrganizations has assumed the authenticated role in this transaction.
// Reject missing membership even for an empty organization.
export async function overview(tx: TransactionSql, id: string, filter?: Filter, itemFilter?:ItemFilter): Promise<Overview> {
  const [counts] = await tx<Overview["counts"][]>`
    select
      (select count(*)::int from peran.suppliers where organization_id=m.organization_id and not archived) supplier,
      (select count(*)::int from peran.items where organization_id=m.organization_id and not archived) item,
      (select count(*)::int from peran.families where organization_id=m.organization_id and not archived) families,
      (select count(distinct order_id)::int from peran.purchase_order_lines
        where organization_id=m.organization_id and not is_deleted) orders,
      (select count(*)::int from peran.purchase_order_lines
        where organization_id=m.organization_id and not is_deleted) lines
    from peran.memberships m
    where m.user_id=auth.uid() and m.active and m.organization_id=${id}`;
  if (!counts) throw Error("DENIED");
  // A new organisation can jump from zero to thousands of rows before ANALYZE.
  await tx`set local enable_nestloop = off`;
  const totals = await tx<(Overview["totals"][number] & {years:number[]})[]>`
    select o.currency,array_agg(distinct extract(year from o.ordered_on)::int) years,sum(l.net_amount)::text amount
    from peran.purchase_orders o join peran.purchase_order_lines l
      on l.organization_id=o.organization_id and l.order_id=o.id
    where o.organization_id=${id} and not l.is_deleted
    group by o.currency order by o.currency`;
  const supplier = await directory(tx,id,filter);
  const item = await itemDirectory(tx,id,itemFilter);
  const families = await segments(tx,id);
  const years=[...new Set(totals.flatMap(r=>r.years))].filter(Number.isInteger).sort((a,b)=>b-a);
  const plants=await tx<Overview["plants"]>`select id,code,name,archived from peran.sites
    where organization_id=${id} order by archived,code`;
  return {id,plants,counts,years,totals:totals.map(({currency,amount})=>({currency,amount})),supplier,item,families};
}
