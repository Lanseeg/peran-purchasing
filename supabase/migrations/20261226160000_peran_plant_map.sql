-- Accounting details stay in the private site_details table.
alter table peran.sites
  add column archived boolean not null default false,
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add constraint plant_coordinates_pair check ((latitude is null) = (longitude is null));
