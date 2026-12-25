-- Supplier facilities have their own legal identity, independent of the buying plant.
alter table peran.supplier_locations
  add column siren text check(siren ~ '^[0-9]{9}$'),
  add column siret text check(siret ~ '^[0-9]{14}$'),
  add column vat text check(length(vat)<=40),
  add column account_code text check(length(account_code)<=80),
  add column payment_terms text check(length(payment_terms)<=120),
  add constraint site_siren_match check(left(siret,9)=siren);
grant insert(siren,siret,vat,account_code,payment_terms),
  update(siren,siret,vat,account_code,payment_terms) on peran.supplier_locations to authenticated;
