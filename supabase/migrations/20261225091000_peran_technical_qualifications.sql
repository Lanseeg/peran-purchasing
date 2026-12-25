-- Append decisions instead of rewriting their evidence or dates.
create table peran.technical_qualifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  supplier_id uuid not null,
  document_id uuid not null,
  kind text not null check (kind in ('supplier','material','process')),
  scope text not null check (length(trim(scope)) between 1 and 160),
  revision integer not null check (revision>0),
  decision text not null check (decision in ('pending','approved','blocked')),
  evidence text not null check (length(evidence)<=500),
  starts date,
  expires date,
  notes text not null check (length(notes)<=1000),
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  foreign key (organization_id,supplier_id) references peran.suppliers(organization_id,id),
  foreign key (organization_id,document_id) references peran.technical_documents(organization_id,id),
  check (expires is null or (starts is not null and expires>=starts)),
  check (decision<>'approved' or (starts is not null and length(trim(evidence))>0))
);
create unique index technical_decision on peran.technical_qualifications
  (organization_id,document_id,supplier_id,kind,lower(scope),revision);

alter table peran.technical_qualifications enable row level security;
revoke all on peran.technical_qualifications from public,anon,authenticated;
grant select,insert (organization_id,supplier_id,document_id,kind,scope,revision,decision,evidence,starts,expires,notes) on peran.technical_qualifications to authenticated;
create policy read_members on peran.technical_qualifications for select to authenticated
  using (organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid())));
create policy write_buyers on peran.technical_qualifications for insert to authenticated
  with check (organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
    and organization_id in (select organization_id from peran.memberships
      where active and user_id=(select auth.uid()) and role in ('admin','buyer')));
