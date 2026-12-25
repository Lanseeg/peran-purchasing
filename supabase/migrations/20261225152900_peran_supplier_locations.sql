alter table peran.supplier_locations
  add column postcode text check(length(postcode)<=20),
  add column latitude numeric check(latitude between -90 and 90),
  add column longitude numeric check(longitude between -180 and 180),
  add constraint location_pair check((latitude is null)=(longitude is null));
alter table peran.supplier_contacts
  add column postcode text check(length(postcode)<=20),
  add column function_icon text check(function_icon in ('finance','logistics','sales','quality','methods','technical','legal'));
grant insert(postcode,latitude,longitude),update(postcode,latitude,longitude) on peran.supplier_locations to authenticated;
grant insert(postcode,function_icon),update(postcode,function_icon) on peran.supplier_contacts to authenticated;
