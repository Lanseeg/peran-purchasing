-- 12B: soft archive, imported line dimensions, reporting currencies.
alter table peran.items add column archived boolean not null default false;
alter table peran.families add column archived boolean not null default false;
alter table peran.categories add column archived boolean not null default false;
alter table peran.subcategories add column archived boolean not null default false;
grant update(archived) on peran.items,peran.families,peran.categories,peran.subcategories to authenticated;
alter table peran.purchase_order_lines add column erp_fields jsonb not null default '{}'::jsonb
  check(jsonb_typeof(erp_fields)='object');
