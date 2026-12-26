alter table peran.technical_qualifications
  alter column supplier_id drop not null,
  add constraint qualification_supplier_required
    check (kind = 'product' or supplier_id is not null);
