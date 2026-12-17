-- 07B.1 • Fail on name collisions. No business data or account is created.
create schema peran;
revoke all on schema peran from public, anon, authenticated;
grant usage on schema peran to authenticated;

create table peran.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  created_at timestamptz not null default now()
);

create table peran.sites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id) on delete restrict,
  code text not null check (code = upper(btrim(code)) and code <> ''),
  name text not null check (length(btrim(name)) > 0),
  unique (organization_id, code),
  unique (organization_id, id)
);

-- Identity is managed by Supabase Auth. The role belongs to the membership.
create table peran.memberships (
  organization_id uuid not null references peran.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','buyer','viewer')),
  active boolean not null default true,
  primary key (organization_id, user_id)
);
create index memberships_by_user on peran.memberships (user_id, organization_id);

alter table peran.organizations enable row level security;
alter table peran.sites enable row level security;
alter table peran.memberships enable row level security;

revoke all on all tables in schema peran from public, anon, authenticated;
grant select on peran.organizations, peran.sites, peran.memberships to authenticated;

create policy own_active_memberships on peran.memberships
  for select to authenticated using (active and user_id = (select auth.uid()));

create policy my_organizations on peran.organizations
  for select to authenticated using (
    id in (select organization_id from peran.memberships
           where active and user_id = (select auth.uid()))
  );

create policy my_sites on peran.sites
  for select to authenticated using (
    organization_id in (select organization_id from peran.memberships
                        where active and user_id = (select auth.uid()))
  );
