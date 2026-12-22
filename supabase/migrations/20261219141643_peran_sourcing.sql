-- 08G. Terms take effect on entry, replacing the previous version for this link.
create table peran.sourcing_terms (
  organization_id uuid not null,
  supplier_id uuid not null,
  site_id uuid not null,
  item_id uuid not null,
  version integer not null check (version > 0),
  price numeric(18,6) not null check (price > 0 and price <> 'NaN'),
  currency text not null check (currency in ('EUR','USD','GBP')),
  unit text not null check (length(btrim(unit)) between 1 and 16),
  moq numeric(18,6) check (moq > 0 and moq <> 'NaN'),
  multiple numeric(18,6) check (multiple > 0 and multiple <> 'NaN'),
  days integer check (days between 0 and 36500),
  incoterm text check (incoterm in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP','FAS','FOB','CFR','CIF')),
  preferred boolean not null default false,
  qualification text not null check (qualification in ('pending','approved','blocked')),
  valid_until date,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,supplier_id,site_id,item_id,version),
  foreign key (organization_id,supplier_id,site_id,item_id)
    references peran.supplier_items(organization_id,supplier_id,site_id,item_id),
  check (not preferred or qualification='approved')
);
alter table peran.sourcing_terms enable row level security;
revoke all on peran.sourcing_terms from public, anon, authenticated;
grant select on peran.sourcing_terms to authenticated;
create policy read_terms on peran.sourcing_terms for select to authenticated using (
  organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid()))
);
-- No UPDATE or DELETE grants. A negotiated change is a new row.
grant insert (organization_id,supplier_id,site_id,item_id,version,price,currency,unit,moq,
  multiple,days,incoterm,preferred,qualification,valid_until) on peran.sourcing_terms to authenticated;
grant insert (organization_id,code,name) on peran.sites to authenticated;
grant insert (organization_id,supplier_id,site_id) on peran.supplier_sites to authenticated;
grant insert (organization_id,supplier_id,site_id,item_id,supplier_reference) on peran.supplier_items to authenticated;

create policy sourcing_admin_site on peran.sites for insert to authenticated with check (
  organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
  and organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid()) and role='admin')
);
do $access$
declare target text;
begin
  foreach target in array array['supplier_sites','supplier_items','sourcing_terms'] loop
    execute format('create policy sourcing_insert on peran.%1$I for insert to authenticated
      with check (
        organization_id <> ''dd08d32b-78fb-4666-a68d-5b63a633c701''::uuid
        and organization_id in (select m.organization_id from peran.memberships m
          where m.user_id = (select auth.uid()) and m.active and m.role in (''admin'',''buyer''))
        and exists (select 1 from peran.suppliers s
          where s.organization_id = %1$I.organization_id and s.id = %1$I.supplier_id and not s.archived)
      )', target);
  end loop;
end
$access$;
