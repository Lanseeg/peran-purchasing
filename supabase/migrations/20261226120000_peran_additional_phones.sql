-- The primary number remains in phone for existing imports and clients.
alter table peran.suppliers add column extra_phones jsonb not null default '[]'
  check(jsonb_typeof(extra_phones)='array'
    and not jsonb_path_exists(extra_phones, '$[*] ? (@.type() != "string" || !(@ like_regex "^.{1,50}$"))'));
alter table peran.supplier_contacts add column extra_phones jsonb not null default '[]'
  check(jsonb_typeof(extra_phones)='array'
    and not jsonb_path_exists(extra_phones, '$[*] ? (@.type() != "string" || !(@ like_regex "^.{1,50}$"))'));
grant insert(extra_phones), update(extra_phones) on peran.suppliers to authenticated;
grant insert(extra_phones), update(extra_phones) on peran.supplier_contacts to authenticated;
