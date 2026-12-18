-- 07B.4. One explicit base per organization. No implicit rate or currency.
create table peran.fx_settings (
  organization_id uuid primary key references peran.organizations(id) on delete restrict,
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$')
);

create table peran.fx_delegations (
  organization_id uuid not null,
  user_id uuid not null,
  granted_by uuid not null default auth.uid(),
  granted_at timestamptz not null default clock_timestamp(),
  primary key (organization_id, user_id),
  foreign key (organization_id, user_id)
    references peran.memberships(organization_id, user_id) on delete cascade
);

-- Rates are append-only for signed-in users. Each correction gets a new id.
-- 1 base_currency = units_per_base quote_currency.
create table peran.fx_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id) on delete restrict,
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$'),
  quote_currency text not null check (quote_currency ~ '^[A-Z]{3}$'),
  kind text not null check (kind in ('daily','monthly','budget')),
  period_start date not null check (isfinite(period_start)),
  units_per_base numeric(28,12) not null check (units_per_base > 0 and units_per_base <> 'NaN'),
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default clock_timestamp(),
  check (base_currency <> quote_currency),
  check (kind = 'daily' or extract(day from period_start) = 1),
  check (kind <> 'budget' or extract(month from period_start) = 1),
  unique (organization_id, id),
  unique (organization_id, base_currency, quote_currency, kind, period_start, recorded_at)
);

alter table peran.fx_settings enable row level security;
alter table peran.fx_delegations enable row level security;
alter table peran.fx_rates enable row level security;
revoke all on peran.fx_settings, peran.fx_delegations, peran.fx_rates from public, anon, authenticated;
grant select on peran.fx_settings, peran.fx_delegations, peran.fx_rates to authenticated;
grant insert (organization_id, base_currency), update (base_currency) on peran.fx_settings to authenticated;
grant insert (organization_id, user_id), delete on peran.fx_delegations to authenticated;
grant insert (organization_id, base_currency, quote_currency, kind, period_start, units_per_base)
  on peran.fx_rates to authenticated;

-- memberships already limits each user to their own active memberships.
create policy read_fx_settings on peran.fx_settings for select to authenticated
  using (organization_id in (select organization_id from peran.memberships where active and user_id = (select auth.uid())));
create policy manage_fx_settings on peran.fx_settings for all to authenticated
  using (organization_id in (select organization_id from peran.memberships
    where active and user_id = (select auth.uid()) and role = 'admin'));

create policy read_own_delegation on peran.fx_delegations for select to authenticated
  using (user_id = (select auth.uid()) and organization_id in
    (select organization_id from peran.memberships where active and user_id = (select auth.uid())));
create policy manage_delegations on peran.fx_delegations for all to authenticated
  using (organization_id in (select organization_id from peran.memberships
    where active and user_id = (select auth.uid()) and role = 'admin'));

create policy read_rates on peran.fx_rates for select to authenticated
  using (organization_id in (select organization_id from peran.memberships where active and user_id = (select auth.uid())));
create policy append_rates on peran.fx_rates for insert to authenticated with check (
  recorded_by = (select auth.uid())
  and exists (select 1 from peran.fx_settings s where s.organization_id = fx_rates.organization_id
              and s.base_currency = fx_rates.base_currency)
  and exists (
    select 1 from peran.memberships m
    where m.organization_id = fx_rates.organization_id and m.active and m.user_id = (select auth.uid())
      and (m.role = 'admin' or (m.role = 'buyer' and exists (
        select 1 from peran.fx_delegations d where d.organization_id = m.organization_id and d.user_id = m.user_id
      )))
  )
);
