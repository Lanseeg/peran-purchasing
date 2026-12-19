-- 08F. References stay stable. Classification and notes belong to the catalogue.
alter table peran.items
  add column revision integer not null default 1,
  add column notes text check (length(notes) <= 2000);

create trigger item_revision before update on peran.items
  for each row execute function peran.bump_supplier_revision();

grant insert (organization_id,code,name,subcategory_id,notes),
  update (name,subcategory_id,notes) on peran.items to authenticated;

do $access$
declare
  allowed text := $policy$
    organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (select m.organization_id from peran.memberships m
      where m.user_id = (select auth.uid()) and m.active and m.role in ('admin','buyer'))
  $policy$;
  valid_name text := $policy$
    length(name) between 1 and 200 and name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  $policy$;
begin
  execute format('create policy item_create on peran.items for insert to authenticated
    with check ((%s) and (%s) and length(code) between 1 and 80
      and code !~ ''[[:cntrl:]]'' and code ~ ''[^[:space:]]'')',allowed,valid_name);
  execute format('create policy item_edit on peran.items for update to authenticated
    using (%s) with check ((%s) and (%s))',allowed,allowed,valid_name);
end
$access$;
