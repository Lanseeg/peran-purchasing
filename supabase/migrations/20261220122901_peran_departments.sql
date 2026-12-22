-- A single optional cost assignment per line. Existing RLS and write permissions apply.
alter table peran.purchase_order_lines add column department_code text
  check (department_code=btrim(department_code) and length(department_code) between 1 and 64);

-- Demo assignments
update peran.purchase_order_lines l
set department_code = case right(o.order_number,1)
  when '1' then 'B2' when '2' then 'U3' when '3' then 'Q1'
  when '4' then case when l.line_no=10 then 'B2'
    when o.currency='GBP' then 'Q1' else 'U3' end end
from peran.purchase_orders o
join peran.organizations org on org.id=o.organization_id
where org.id='dd08d32b-78fb-4666-a68d-5b63a633c701' and org.name='Hermin Co. · Démo Peran'
  and o.source_key='DEMO:100' and o.order_number ~ '^45202[3-6]00[1-5][1-4]$'
  and l.organization_id=o.organization_id and l.order_id=o.id and l.source_key=o.source_key
  and l.line_no in (10,20) and l.department_code is null and not l.is_deleted;
