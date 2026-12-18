-- 08A. No supplier data is created by this migration.
grant insert (organization_id, code, name) on peran.suppliers to authenticated;

create policy supplier_creation on peran.suppliers for insert to authenticated
  with check (
    organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (
      select m.organization_id from peran.memberships m
      where m.user_id = (select auth.uid()) and m.active and m.role in ('admin','buyer')
    )
    and length(code) between 1 and 80 and length(name) between 1 and 200
    and code !~ '[[:cntrl:]]' and name !~ '[[:cntrl:]]'
    and code ~ '[^[:space:]]' and name ~ '[^[:space:]]'
  );
