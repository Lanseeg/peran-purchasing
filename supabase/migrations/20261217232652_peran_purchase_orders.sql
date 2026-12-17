-- 07B.3. source_key identifies an ERP instance AND its client, never a report.
create table peran.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id) on delete restrict,
  source_key text not null check (source_key = upper(btrim(source_key)) and source_key <> ''),
  order_number text not null check (order_number = btrim(order_number) and order_number <> ''),
  supplier_id uuid not null,
  ordered_on date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  unique (organization_id, source_key, order_number),
  unique (organization_id, source_key, id),
  foreign key (organization_id, supplier_id) references peran.suppliers(organization_id, id)
);

-- A source reference can be absent, or present but not yet mapped.
-- net_amount is the signed line total from the ERP, in the order currency.
create table peran.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  source_key text not null,
  order_id uuid not null,
  line_no integer not null check (line_no > 0),
  site_id uuid not null,
  source_item text,
  description text,
  item_id uuid,
  quantity numeric(24,6) not null check (quantity >= 0 and quantity <> 'NaN'),
  order_unit text not null check (btrim(order_unit) <> ''),
  net_price numeric(24,8) check (net_price <> 'NaN'),
  price_unit integer check (price_unit > 0),
  price_uom text check (btrim(price_uom) <> ''),
  net_amount numeric(24,6) not null check (net_amount <> 'NaN'),
  is_deleted boolean not null default false,
  source_as_of timestamptz not null check (isfinite(source_as_of)),
  check (num_nonnulls(net_price, price_unit, price_uom) in (0, 3)),
  unique (organization_id, order_id, line_no),
  unique (organization_id, source_key, id),
  foreign key (organization_id, source_key, order_id)
    references peran.purchase_orders(organization_id, source_key, id),
  foreign key (organization_id, site_id) references peran.sites(organization_id, id),
  foreign key (organization_id, item_id) references peran.items(organization_id, id)
);

-- Each movement has its own identity. Reversals carry negative quantities.
create table peran.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  source_key text not null,
  line_id uuid not null,
  document_year integer not null check (document_year between 1000 and 9999),
  document_number text not null check (document_number = btrim(document_number) and document_number <> ''),
  document_line integer not null check (document_line > 0),
  posted_on date not null,
  quantity numeric(24,6) not null check (quantity <> 0 and quantity <> 'NaN'),
  unit text not null check (btrim(unit) <> ''),
  unique (organization_id, source_key, document_year, document_number, document_line),
  foreign key (organization_id, source_key, line_id)
    references peran.purchase_order_lines(organization_id, source_key, id)
);

create index orders_by_supplier_date on peran.purchase_orders (organization_id, supplier_id, ordered_on);
create index lines_by_item_site on peran.purchase_order_lines (organization_id, item_id, site_id);
create index receipts_by_line on peran.goods_receipts (organization_id, line_id, posted_on);

alter table peran.purchase_orders enable row level security;
alter table peran.purchase_order_lines enable row level security;
alter table peran.goods_receipts enable row level security;
revoke all on peran.purchase_orders, peran.purchase_order_lines, peran.goods_receipts
  from public, anon, authenticated;
grant select on peran.purchase_orders, peran.purchase_order_lines, peran.goods_receipts to authenticated;
create policy active_members_read on peran.purchase_orders for select to authenticated
  using (organization_id in (select m.organization_id from peran.memberships m
    where m.active and m.user_id = (select auth.uid())));
create policy active_members_read on peran.purchase_order_lines for select to authenticated
  using (organization_id in (select m.organization_id from peran.memberships m
    where m.active and m.user_id = (select auth.uid())));
create policy active_members_read on peran.goods_receipts for select to authenticated
  using (organization_id in (select m.organization_id from peran.memberships m
    where m.active and m.user_id = (select auth.uid())));
