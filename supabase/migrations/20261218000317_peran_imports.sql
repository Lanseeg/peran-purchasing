-- 07B.5: each profile row is one version. A run always references the exact version.
create table peran.import_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id) on delete restrict,
  source_key text not null check (source_key = upper(btrim(source_key)) and source_key <> ''),
  report text not null check (btrim(report) <> ''),
  variant text not null check (btrim(variant) <> ''),
  revision integer not null check (revision > 0),
  locale text not null check (btrim(locale) <> ''),
  header_row integer not null check (header_row > 0),
  column_map jsonb not null check (jsonb_typeof(column_map)='object' and column_map <> '{}'::jsonb),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, source_key, report, variant, locale, revision),
  unique (organization_id, source_key, id)
);

create table peran.import_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  source_key text not null,
  profile_id uuid not null,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  source_as_of timestamptz not null check (isfinite(source_as_of)),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  status text not null default 'preview' check (status in ('preview','rejected','cancelled','applied','failed')),
  applied_at timestamptz,
  applied_by uuid,
  row_count integer not null check (row_count > 0),
  check ((status='applied') = (applied_at is not null)),
  check ((status='applied') = (applied_by is not null)),
  foreign key (organization_id, source_key, profile_id)
    references peran.import_profiles(organization_id, source_key, id),
  unique (organization_id, id),
  unique (organization_id, source_key, id)
);

-- Previews and failed attempts never prevent a retry. Guard concurrent confirmations.
create unique index applied_file_once on peran.import_runs(organization_id, source_key, file_sha256)
  where status='applied';
create index import_history on peran.import_runs (organization_id, created_at desc);

create table peran.import_issues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  sheet_row integer check (sheet_row > 0),
  field text,
  severity text not null check (severity in ('warning','error')),
  code text not null check (code ~ '^[A-Z][A-Z0-9_]*$'),
  foreign key (organization_id, run_id) references peran.import_runs(organization_id, id)
);
create index issues_by_run on peran.import_issues(organization_id, run_id, sheet_row);

-- Only changed lines. JSON snapshots preserve PostgreSQL numeric precision.
create table peran.import_changes (
  organization_id uuid not null,
  source_key text not null,
  run_id uuid not null,
  line_id uuid not null,
  sheet_row integer not null check (sheet_row > 0),
  before_state jsonb check (jsonb_typeof(before_state)='object'),
  after_state jsonb not null check (jsonb_typeof(after_state)='object'),
  primary key (organization_id, run_id, line_id),
  foreign key (organization_id, source_key, run_id)
    references peran.import_runs(organization_id, source_key, id),
  foreign key (organization_id, source_key, line_id)
    references peran.purchase_order_lines(organization_id, source_key, id)
);
create index changes_by_line on peran.import_changes(organization_id, line_id);

-- No general client-side write access to imports or commercial snapshots.
do $imports$
declare target text;
begin
  foreach target in array array['import_profiles','import_runs','import_issues','import_changes'] loop
    execute format('alter table peran.%I enable row level security',target);
    execute format('revoke all on peran.%I from public, anon, authenticated',target);
    execute format('grant select on peran.%I to authenticated',target);
    execute format('create policy import_read on peran.%I for select to authenticated
      using (organization_id in (select m.organization_id from peran.memberships m
      where m.active and m.role in (''admin'',''buyer'') and m.user_id = (select auth.uid())))',target);
  end loop;
end
$imports$;
