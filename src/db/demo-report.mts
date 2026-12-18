// Fixed scope. Do not accept an organization ID from a browser.
export const demoReport = `
with demo as (
  select id from peran.organizations
  where id='dd08d32b-78fb-4666-a68d-5b63a633c701' and name='Hermin Co. · Démo Peran'
), amounts as (
  select o.id, l.source_item, l.net_amount,
    case when o.currency='EUR' then 1 else fx.units_per_base end as rate
  from demo d join peran.purchase_orders o on o.organization_id=d.id
  join peran.purchase_order_lines l on l.organization_id=d.id and l.order_id=o.id
  left join lateral (
    select units_per_base from peran.fx_rates
    where organization_id=d.id and base_currency='EUR' and quote_currency=o.currency
      and kind='budget' and period_start=date_trunc('year',o.ordered_on::timestamp)::date
    order by recorded_at desc limit 1
  ) fx on true
  where o.source_key='DEMO:100' and not l.is_deleted
)
select count(distinct id)::int as orders, count(*)::int as lines,
  count(*) filter (where source_item is null)::int as missing_source_codes,
  case when count(rate)=count(*) then round(sum(net_amount/rate),2)::text end as total_eur
from amounts`;
