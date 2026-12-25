-- A released index is immutable. Replacing it retires the old row in the same transaction.
create table peran.technical_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  kind text not null check (kind in ('customer','standard')),
  issuer text not null check (length(trim(issuer)) between 1 and 120),
  code text not null check (length(trim(code)) between 1 and 80),
  edition text not null check (length(trim(edition)) between 1 and 40),
  title text not null check (length(trim(title)) between 1 and 200),
  scope text not null check (length(scope)<=1500),
  link text not null check (link='' or (link like 'https://%' and length(link)<=1000)),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  unique (organization_id,id)
);
create unique index technical_edition on peran.technical_documents
  (organization_id,kind,lower(issuer),lower(code),lower(edition));
create unique index technical_current on peran.technical_documents
  (organization_id,kind,lower(issuer),lower(code)) where not archived;

alter table peran.technical_documents enable row level security;
revoke all on peran.technical_documents from public,anon,authenticated;
grant select,insert (organization_id,kind,issuer,code,edition,title,scope,link) on peran.technical_documents to authenticated;
create policy read_members on peran.technical_documents for select to authenticated
  using (organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid())));
create policy write_buyers on peran.technical_documents for insert to authenticated
  with check (organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
    and organization_id in (select organization_id from peran.memberships
      where active and user_id=(select auth.uid()) and role in ('admin','buyer')));
grant update (archived) on peran.technical_documents to authenticated;
create policy retire_buyers on peran.technical_documents for update to authenticated
  using (not archived and organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
    and organization_id in (select organization_id from peran.memberships
      where active and user_id=(select auth.uid()) and role in ('admin','buyer')))
  with check (archived);
