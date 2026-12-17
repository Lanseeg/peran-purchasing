-- 07B.2 • One supplier and item master per organization.
-- Codes are strings. SAP leading zeroes are significant.

create table peran.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  code text not null check (code = btrim(code) and code <> ''),
  name text not null check (name = btrim(name) and name <> ''),
  unique (organization_id, id),
  unique (organization_id, code)
);

create table peran.supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  supplier_id uuid not null,
  name text not null check (name = btrim(name) and name <> ''),
  email text check (email = btrim(email) and email <> ''),
  phone text check (phone = btrim(phone) and phone <> ''),
  unique (organization_id, id),
  foreign key (organization_id, supplier_id)
    references peran.suppliers (organization_id, id)
);

create table peran.families (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  name text not null check (name = btrim(name) and name <> ''),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table peran.categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  family_id uuid not null,
  name text not null check (name = btrim(name) and name <> ''),
  unique (organization_id, id),
  unique (organization_id, family_id, name),
  foreign key (organization_id, family_id)
    references peran.families (organization_id, id)
);

create table peran.subcategories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  category_id uuid not null,
  name text not null check (name = btrim(name) and name <> ''),
  unique (organization_id, id),
  unique (organization_id, category_id, name),
  foreign key (organization_id, category_id)
    references peran.categories (organization_id, id)
);

create table peran.items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  code text not null check (code = btrim(code) and code <> ''),
  name text not null check (name = btrim(name) and name <> ''),
  subcategory_id uuid,
  unique (organization_id, id),
  unique (organization_id, code),
  foreign key (organization_id, subcategory_id)
    references peran.subcategories (organization_id, id)
);

create table peran.supplier_sites (
  organization_id uuid not null references peran.organizations(id),
  supplier_id uuid not null,
  site_id uuid not null,
  primary key (organization_id, supplier_id, site_id),
  foreign key (organization_id, supplier_id)
    references peran.suppliers (organization_id, id),
  foreign key (organization_id, site_id)
    references peran.sites (organization_id, id)
);

create table peran.supplier_items (
  organization_id uuid not null references peran.organizations(id),
  supplier_id uuid not null,
  site_id uuid not null,
  item_id uuid not null,
  supplier_reference text check (supplier_reference = btrim(supplier_reference) and supplier_reference <> ''),
  primary key (organization_id, supplier_id, site_id, item_id),
  foreign key (organization_id, supplier_id, site_id)
    references peran.supplier_sites (organization_id, supplier_id, site_id),
  foreign key (organization_id, item_id)
    references peran.items (organization_id, id)
);

create table peran.classification_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  source_profile text not null check (source_profile = btrim(source_profile) and source_profile <> ''),
  source_label text not null check (source_label = btrim(source_label) and source_label <> ''),
  subcategory_id uuid not null,
  unique (organization_id, id),
  unique (organization_id, source_profile, source_label),
  foreign key (organization_id, subcategory_id)
    references peran.subcategories (organization_id, id)
);

create index contacts_by_supplier on peran.supplier_contacts (organization_id, supplier_id);
create index items_by_subcategory on peran.items (organization_id, subcategory_id);
create index suppliers_by_site on peran.supplier_sites (organization_id, site_id);
create index sources_by_item on peran.supplier_items (organization_id, item_id, site_id);
create index rules_by_subcategory on peran.classification_rules (organization_id, subcategory_id);

-- Apply identical read-only permissions to the nine new tables only.
do $catalog$
declare
  target text;
begin
  foreach target in array array[
    'suppliers',
    'supplier_contacts',
    'families',
    'categories',
    'subcategories',
    'items',
    'supplier_sites',
    'supplier_items',
    'classification_rules'
  ] loop
    execute format('alter table peran.%I enable row level security', target);
    execute format('revoke all on peran.%I from public, anon, authenticated', target);
    execute format('grant select on peran.%I to authenticated', target);
    execute format('create policy active_members_read on peran.%I
      for select to authenticated using (
        organization_id in (select m.organization_id from peran.memberships m
                            where m.active and m.user_id = (select auth.uid()))
      )', target);
  end loop;
end
$catalog$;
