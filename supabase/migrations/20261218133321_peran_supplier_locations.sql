-- Supplier facilities are distinct from the purchasing organization's own sites.
create table peran.supplier_locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  supplier_id uuid not null,
  code text not null check (code = btrim(code) and length(code) between 1 and 80),
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  address text check (length(address) <= 300),
  city text check (length(city) <= 120),
  country text check (length(country) <= 100),
  unique (organization_id, supplier_id, id),
  unique (organization_id, supplier_id, code),
  foreign key (organization_id, supplier_id) references peran.suppliers (organization_id, id)
);
alter table peran.supplier_locations enable row level security;
revoke all on peran.supplier_locations from public, anon, authenticated;
grant select on peran.supplier_locations to authenticated;
create policy active_members_read on peran.supplier_locations for select to authenticated using (
  organization_id in (select m.organization_id from peran.memberships m
    where m.active and m.user_id = (select auth.uid()))
);

-- NULL means the contact covers the entire supplier, including previous records.
alter table peran.supplier_contacts
  add column job_title text check (length(job_title) <= 120),
  add column location_id uuid,
  add foreign key (organization_id, supplier_id, location_id)
    references peran.supplier_locations (organization_id, supplier_id, id);

grant insert (organization_id,supplier_id,code,name,address,city,country)
  on peran.supplier_locations to authenticated;
grant insert (organization_id,supplier_id,location_id,name,job_title,email,phone)
  on peran.supplier_contacts to authenticated;

do $access$
declare target text;
begin
  foreach target in array array['supplier_locations','supplier_contacts'] loop
    execute format('create policy supplier_directory_insert on peran.%1$I
      for insert to authenticated with check (
        organization_id <> ''dd08d32b-78fb-4666-a68d-5b63a633c701''::uuid
        and organization_id in (select m.organization_id from peran.memberships m
          where m.user_id = (select auth.uid()) and m.active and m.role in (''admin'',''buyer''))
        and exists (select 1 from peran.suppliers s
          where s.organization_id = %1$I.organization_id and s.id = %1$I.supplier_id and not s.archived)
      )', target);
  end loop;
end
$access$;
