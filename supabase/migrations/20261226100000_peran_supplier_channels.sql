alter table peran.suppliers add column phone text check(length(phone)<=50);
alter table peran.supplier_contacts add column teams_url text
  check(length(teams_url)<=2048 and teams_url ~ '^https://(teams\.microsoft\.com|teams\.cloud\.microsoft|teams\.live\.com|teams\.ms)/');
grant insert(phone),update(phone) on peran.suppliers to authenticated;
grant insert(teams_url),update(teams_url) on peran.supplier_contacts to authenticated;
