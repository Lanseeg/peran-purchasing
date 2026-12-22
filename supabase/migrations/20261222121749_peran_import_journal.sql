-- 09G.3B–10. Writes are made by the authenticated server transaction only.
create table peran.import_journal (
  organization_id uuid not null,
  run_id uuid primary key,
  summary jsonb not null,
  changes jsonb not null,
  reversed_at timestamptz,
  reversed_by uuid,
  foreign key (organization_id,run_id) references peran.import_runs(organization_id,id)
);
create table peran.erp_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  source_key text not null,
  site_id uuid not null,
  kind text not null check(kind in ('items','suppliers')),
  external_code text not null,
  item_id uuid, supplier_id uuid,
  check((kind='items' and item_id is not null and supplier_id is null)
     or (kind='suppliers' and supplier_id is not null and item_id is null)),
  unique(organization_id,source_key,site_id,kind,external_code),
  foreign key(organization_id,site_id) references peran.sites(organization_id,id),
  foreign key(organization_id,item_id) references peran.items(organization_id,id),
  foreign key(organization_id,supplier_id) references peran.suppliers(organization_id,id)
);
create table peran.open_positions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  source_key text not null,
  line_id uuid not null unique,
  remaining numeric(24,6) not null check(remaining>=0),
  due date,
  observed_at timestamptz not null,
  foreign key(organization_id,source_key,line_id)
    references peran.purchase_order_lines(organization_id,source_key,id)
);
alter table peran.import_journal enable row level security;
alter table peran.erp_links enable row level security;
alter table peran.open_positions enable row level security;
revoke all on peran.import_journal,peran.erp_links,peran.open_positions from public,anon,authenticated;
grant select on peran.open_positions to authenticated;
create policy position_read on peran.open_positions for select to authenticated using (
 organization_id in (select organization_id from peran.memberships where active and user_id=(select auth.uid()))
);
