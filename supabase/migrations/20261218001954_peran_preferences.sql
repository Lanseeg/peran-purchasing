-- 07B.6. A layout contains only window geometry and state, never purchase data.
create function peran.valid_layout_v1(layout jsonb) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare
  entry record;
  field text;
begin
  if jsonb_typeof(layout) <> 'object' or octet_length(layout::text) > 16384 then
    return false;
  end if;
  for entry in select * from jsonb_each(layout) loop
    if entry.key !~ '^[a-z][a-z0-9_-]{0,39}$' or jsonb_typeof(entry.value) <> 'object' then
      return false;
    end if;
    if (entry.value - array['left','top','width','height','state']) <> '{}'::jsonb
       or (entry.value->>'state' in ('open','minimized','closed')) is not true then
      return false;
    end if;
    foreach field in array array['left','top','width','height'] loop
      if jsonb_typeof(entry.value->field) is distinct from 'number' then return false; end if;
      if abs((entry.value->>field)::numeric) > 100000
         or (field in ('width','height') and (entry.value->>field)::numeric <= 0) then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function peran.valid_layout_v1(jsonb) from public, anon;
grant execute on function peran.valid_layout_v1(jsonb) to authenticated;

create table peran.user_preferences (
  organization_id uuid not null,
  user_id uuid not null,
  theme text not null default 'dark' check (theme in ('dark','light')),
  language text not null default 'fr' check (language in ('fr','en')),
  display_currency text check (display_currency ~ '^[A-Z]{3}$'),
  animations boolean not null default true,
  chart_mode text not null default 'percent' check (chart_mode in ('percent','amount')),
  layout_version integer not null default 1 check (layout_version = 1),
  layout jsonb not null default '{}' check (peran.valid_layout_v1(layout)),
  primary key (organization_id, user_id),
  foreign key (organization_id, user_id) references peran.memberships on delete cascade
);

create table peran.favorite_suppliers (
  organization_id uuid not null,
  user_id uuid not null,
  supplier_id uuid not null,
  primary key (organization_id, user_id, supplier_id),
  foreign key (organization_id, user_id) references peran.memberships on delete cascade,
  foreign key (organization_id, supplier_id) references peran.suppliers(organization_id, id) on delete cascade
);
create index favorite_suppliers_by_target on peran.favorite_suppliers (organization_id, supplier_id);

create table peran.favorite_items (
  organization_id uuid not null,
  user_id uuid not null,
  item_id uuid not null,
  primary key (organization_id, user_id, item_id),
  foreign key (organization_id, user_id) references peran.memberships on delete cascade,
  foreign key (organization_id, item_id) references peran.items(organization_id, id) on delete cascade
);
create index favorite_items_by_target on peran.favorite_items (organization_id, item_id);

alter table peran.user_preferences enable row level security;
revoke all on peran.user_preferences from public, anon, authenticated;
grant select, insert, delete on peran.user_preferences to authenticated;
create policy personal on peran.user_preferences for all to authenticated
  using (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ))
  with check (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ));

alter table peran.favorite_suppliers enable row level security;
revoke all on peran.favorite_suppliers from public, anon, authenticated;
grant select, insert, delete on peran.favorite_suppliers to authenticated;
create policy personal on peran.favorite_suppliers for all to authenticated
  using (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ))
  with check (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ));

alter table peran.favorite_items enable row level security;
revoke all on peran.favorite_items from public, anon, authenticated;
grant select, insert, delete on peran.favorite_items to authenticated;
create policy personal on peran.favorite_items for all to authenticated
  using (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ))
  with check (user_id = (select auth.uid()) and organization_id in (
    select organization_id from peran.memberships where active and user_id = (select auth.uid())
  ));
grant update (theme, language, display_currency, animations, chart_mode, layout_version, layout)
  on peran.user_preferences to authenticated;
