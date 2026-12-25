alter table peran.supplier_erp
  add column siren text check(siren ~ '^[0-9]{9}$'),
  add column siret text check(siret ~ '^[0-9]{14}$'),
  add constraint matching_siren check(left(siret,9)=siren);

create table peran.item_documents(
  organization_id uuid not null,
  item_id uuid not null,
  document_id uuid not null,
  primary key (organization_id,item_id,document_id),
  foreign key (organization_id,item_id) references peran.items(organization_id,id),
  foreign key (organization_id,document_id) references peran.technical_documents(organization_id,id)
);

alter table peran.item_documents enable row level security;
revoke all on peran.item_documents from public,anon,authenticated;
grant select,insert (organization_id,item_id,document_id) on peran.item_documents to authenticated;
create policy read_members on peran.item_documents for select to authenticated
  using (organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid())));
create policy write_buyers on peran.item_documents for insert to authenticated
  with check (organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
    and organization_id in (select organization_id from peran.memberships
      where active and user_id=(select auth.uid()) and role in ('admin','buyer')));
grant delete on peran.item_documents to authenticated;
create policy unlink_buyers on peran.item_documents for delete to authenticated
  using (organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
    and organization_id in (select organization_id from peran.memberships
      where active and user_id=(select auth.uid()) and role in ('admin','buyer')));
