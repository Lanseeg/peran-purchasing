import type { TransactionSql } from "postgres";

type Scope = {
  organizationId: string;
  base: string;
  from: string;
  through: string;
  kind: "daily" | "monthly" | "budget";
  // Freeze rate revisions at this instant. Store the base and cutoff with the report.
  asOf: string;
  scenario?: { currency: string; unitsPerBase: string };
};

// Run only in a transaction scoped to the signed-in user. No writes.
// Compare committed amounts, never receipts. Suppress partial portfolio totals.
export async function exposure(tx: TransactionSql, scope: Scope) {
  const { organizationId, base, from, through, kind, asOf, scenario } = scope;
  if (!/^[A-Z]{3}$/.test(base) || !["daily","monthly","budget"].includes(kind)
    || ![from, through].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) || from > through
    || !/(Z|[+-]\d\d:\d\d)$/.test(asOf)) throw new Error("INVALID_FX_SCOPE");
  if (scenario && (scenario.currency === base || !/^[A-Z]{3}$/.test(scenario.currency)
    || !/^\d{1,16}(\.\d{1,12})?$/.test(scenario.unitsPerBase)
    || !/[1-9]/.test(scenario.unitsPerBase))) throw new Error("INVALID_FX_SCENARIO");

  const grain = { daily: "day", monthly: "month", budget: "year" }[kind];
  return tx`
    with amounts as (
      select o.currency, date_trunc(${grain}, o.ordered_on::timestamp)::date as period,
             sum(l.net_amount) as original
      from peran.purchase_orders o
      join peran.purchase_order_lines l on l.order_id=o.id and l.organization_id=o.organization_id
      where o.organization_id=${organizationId} and not l.is_deleted
        and o.ordered_on between ${from}::date and ${through}::date
      group by 1,2
    ), converted as (
      select a.*, case when a.currency=${base} then a.original
        else a.original/r.units_per_base end as amount
      from amounts a
      left join lateral (
        select units_per_base from peran.fx_rates
        where organization_id=${organizationId} and base_currency=${base}
          and quote_currency=a.currency and kind=${kind} and period_start=a.period
          and recorded_at <= ${asOf}::timestamptz
        order by recorded_at desc limit 1
      ) r on true
    ), grouped as (
      select currency, sum(original) as original_amount,
        array_agg(period::text order by period) filter (where amount is null) as missing_periods,
        case when count(amount)=count(*) then sum(amount) end as base_amount
      from converted group by currency
    ), totals as (
      select *, case when bool_and(base_amount is not null) over ()
        then sum(base_amount) over () end as portfolio_total
      from grouped
    ), simulated as (
      select *, round(100*base_amount/nullif(portfolio_total,0), 4) as percent,
      case when currency=${scenario?.currency ?? null} and base_amount is not null
        then original_amount/${scenario?.unitsPerBase ?? null}::numeric
        else base_amount end as simulated_amount
      from totals
    )
    select *, case when portfolio_total is not null then sum(simulated_amount) over () end as simulated_total
    from simulated order by currency`;
}
