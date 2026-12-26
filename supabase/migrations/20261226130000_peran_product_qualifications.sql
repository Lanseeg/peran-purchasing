alter table peran.technical_qualifications
  add column item_id uuid,
  add foreign key (organization_id,item_id) references peran.items(organization_id,id),
  drop constraint technical_qualifications_kind_check,
  add constraint qualification_subject check (
    (kind='product' and item_id is not null) or
    (kind in ('supplier','material','process') and item_id is null)
  );
create unique index technical_decision_subject on peran.technical_qualifications
  (organization_id,document_id,supplier_id,kind,item_id,lower(scope),revision) nulls not distinct;
drop index peran.technical_decision;
grant insert (item_id) on peran.technical_qualifications to authenticated;
