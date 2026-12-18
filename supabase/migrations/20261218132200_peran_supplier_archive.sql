-- 08B. Preserve every existing supplier and its references.
alter table peran.suppliers
  add column archived boolean not null default false,
  add column revision integer not null default 1;

create function peran.bump_supplier_revision() returns trigger
  language plpgsql set search_path = pg_catalog as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function peran.bump_supplier_revision() from public, anon, authenticated;
create trigger supplier_revision before update on peran.suppliers
  for each row execute function peran.bump_supplier_revision();

grant update (name, archived) on peran.suppliers to authenticated;
create policy supplier_update on peran.suppliers for update to authenticated
  using (
    organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (
      select m.organization_id from peran.memberships m
      where m.user_id = (select auth.uid()) and m.active and m.role in ('admin','buyer')
    )
  )
  with check (
    organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (
      select m.organization_id from peran.memberships m
      where m.user_id = (select auth.uid()) and m.active and m.role in ('admin','buyer')
    )
    and length(name) between 1 and 200 and name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  );
