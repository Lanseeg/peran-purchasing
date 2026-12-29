-- Private admin metadata, accessed via the verified administration transaction.
create table peran.site_details (
  organization_id uuid not null,
  site_id uuid not null,
  details jsonb not null check (jsonb_typeof(details)='object'),
  revision integer not null default 1,
  primary key (organization_id,site_id),
  foreign key (organization_id,site_id) references peran.sites(organization_id,id) on delete cascade
);
alter table peran.site_details enable row level security;
revoke all on peran.site_details from public, anon, authenticated;
-- Existing segment policies enforce active buyer/admin and exclude the demo.
-- Composite foreign keys enforce same-organization parentage.
grant update(family_id) on peran.categories to authenticated;
grant update(category_id) on peran.subcategories to authenticated;
