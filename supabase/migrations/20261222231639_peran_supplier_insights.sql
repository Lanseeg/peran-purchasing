-- 11. Keep annual buyer assessments independent from imported ERP records.
create table peran.supplier_reviews (
  organization_id uuid not null,
  supplier_id uuid not null,
  fiscal_year integer not null check(fiscal_year between 1900 and 2200),
  turnover numeric(22,2) check(turnover > 0),
  currency text not null check(currency in ('EUR','USD','GBP')),
  attraction integer check(attraction between 0 and 10),
  grades text not null check(grades ~ '^[ABCD-]{12}$'),
  revision integer not null default 1,
  primary key(organization_id,supplier_id,fiscal_year),
  foreign key(organization_id,supplier_id) references peran.suppliers(organization_id,id)
);
create table peran.supplier_erp (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  supplier_id uuid not null,
  site_id uuid not null,
  source_key text not null,
  external_code text not null,
  street text, postcode text, city text, country text, phone text, email text,
  vat text, terms text, incoterm text, industry text,
  observed_at timestamptz not null,
  unique(organization_id,site_id,source_key,external_code),
  foreign key(organization_id,supplier_id) references peran.suppliers(organization_id,id),
  foreign key(organization_id,site_id) references peran.sites(organization_id,id)
);
create index supplier_erp_lookup on peran.supplier_erp(organization_id,supplier_id);
alter table peran.supplier_reviews enable row level security;
alter table peran.supplier_erp enable row level security;
revoke all on peran.supplier_reviews,peran.supplier_erp from public,anon,authenticated;
grant select on peran.supplier_reviews,peran.supplier_erp to authenticated;
grant insert,update on peran.supplier_reviews to authenticated;
create policy erp_read on peran.supplier_erp for select to authenticated using (
 organization_id in (select organization_id from peran.memberships where active and user_id=(select auth.uid()))
);
create policy review_read on peran.supplier_reviews for select to authenticated using (
 organization_id in (select organization_id from peran.memberships where active and user_id=(select auth.uid()))
);
create policy review_write on peran.supplier_reviews for all to authenticated using (
 organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701' and
 organization_id in (select organization_id from peran.memberships where active and user_id=(select auth.uid()) and role in ('admin','buyer'))
);
