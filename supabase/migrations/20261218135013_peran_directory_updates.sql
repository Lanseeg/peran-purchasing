-- 08D. Preserve IDs, location codes and contact links through archiving.
alter table peran.supplier_locations
  add column archived boolean not null default false,
  add column revision integer not null default 1;
alter table peran.supplier_contacts
  add column archived boolean not null default false,
  add column revision integer not null default 1;

grant update (name,address,city,country,archived) on peran.supplier_locations to authenticated;
grant update (name,job_title,email,phone,location_id,archived) on peran.supplier_contacts to authenticated;

-- Serialize changes on the parent. Never detach or archive contacts implicitly.
create function peran.guard_directory_entry() returns trigger
  language plpgsql set search_path = pg_catalog as $$
begin
  perform 1 from peran.suppliers where organization_id = new.organization_id
    and id = new.supplier_id and not archived for update;
  if not found then raise exception 'STALE_SUPPLIER' using errcode = '42501'; end if;
  if tg_table_name = 'supplier_locations' then
    if new.archived and exists (
      select 1 from peran.supplier_contacts where organization_id = new.organization_id
        and supplier_id = new.supplier_id and location_id = new.id and not archived
    ) then raise exception 'ACTIVE_CONTACTS'; end if;
  elsif not new.archived and new.location_id is not null then
    if exists (select 1 from peran.supplier_locations where organization_id = new.organization_id
      and supplier_id = new.supplier_id and id = new.location_id and archived)
    then raise exception 'ARCHIVED_LOCATION'; end if;
  end if;
  if tg_op = 'UPDATE' then new.revision := old.revision + 1; end if;
  return new;
end;
$$;
revoke all on function peran.guard_directory_entry() from public, anon, authenticated;

do $access$
declare target text;
begin
  foreach target in array array['supplier_locations','supplier_contacts'] loop
    execute format('create trigger guard_entry before insert or update on peran.%I
      for each row execute function peran.guard_directory_entry()', target);
    -- PostgreSQL also applies USING to the new row when WITH CHECK is omitted.
    execute format('create policy supplier_directory_update on peran.%1$I
      for update to authenticated using (
        organization_id <> ''dd08d32b-78fb-4666-a68d-5b63a633c701''::uuid
        and organization_id in (select m.organization_id from peran.memberships m
          where m.user_id = (select auth.uid()) and m.active and m.role in (''admin'',''buyer''))
        and exists (select 1 from peran.suppliers s
          where s.organization_id = %1$I.organization_id and s.id = %1$I.supplier_id and not s.archived)
      )', target);
  end loop;
end
$access$;
