-- 09F. Keep the source snapshot intact. A remembered decision suggests, never auto-posts.
create table peran.item_matches (
  organization_id uuid not null,
  source_key text not null,
  line_id uuid not null,
  supplier_id uuid not null,
  site_id uuid not null,
  label text not null,
  item_id uuid not null,
  remembered boolean not null,
  decided_by uuid not null,
  decided_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,line_id),
  foreign key (organization_id,source_key,line_id)
    references peran.purchase_order_lines(organization_id,source_key,id),
  foreign key (organization_id,item_id) references peran.items(organization_id,id),
  foreign key (organization_id,supplier_id) references peran.suppliers(organization_id,id),
  foreign key (organization_id,site_id) references peran.sites(organization_id,id)
);
create index remembered_matches on peran.item_matches
  (organization_id,source_key,supplier_id,site_id,md5(label)) where remembered;
alter table peran.item_matches enable row level security;
revoke all on peran.item_matches from public,anon,authenticated;
grant select on peran.item_matches to authenticated;
create policy read_matches on peran.item_matches for select to authenticated using (
  organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid()))
);

-- No direct UPDATE grant on the ERP table. Only fill a previously empty internal link.
create function peran.confirm_item_match(org uuid, target uuid, snapshot timestamptz,
  expected_supplier uuid, expected_site uuid, expected_text text, article text, remember boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  chosen uuid;
  src text;
  normalized text;
begin
  if org='dd08d32b-78fb-4666-a68d-5b63a633c701' or not exists (
    select from peran.memberships m where m.organization_id=org and m.user_id=actor
      and m.active and m.role in ('admin','buyer')
  ) then raise exception 'DENIED'; end if;

  select i.id into strict chosen from peran.items i where i.organization_id=org and i.code=article;
  normalized := btrim(upper(regexp_replace(coalesce(expected_text,''),'[[:space:]]+',' ','g')));
  if remember and normalized='' then raise exception 'EMPTY_LABEL'; end if;
  update peran.purchase_order_lines l set item_id=chosen
    from peran.purchase_orders o
    where l.organization_id=org and l.id=target and l.item_id is null and not l.is_deleted
      and nullif(btrim(l.source_item),'') is null and l.source_as_of=snapshot
      and l.description is not distinct from expected_text and l.site_id=expected_site
      and o.organization_id=org and o.id=l.order_id and o.supplier_id=expected_supplier
    returning l.source_key into src;
  if not found then raise exception 'STALE_MATCH'; end if;
  insert into peran.item_matches(organization_id,source_key,line_id,supplier_id,
    site_id,label,item_id,remembered,decided_by)
    values(org,src,target,expected_supplier,expected_site,normalized,chosen,remember,actor);
end
$$;
revoke all on function peran.confirm_item_match(uuid,uuid,timestamptz,uuid,uuid,text,text,boolean)
  from public,anon,authenticated;
grant execute on function peran.confirm_item_match(uuid,uuid,timestamptz,uuid,uuid,text,text,boolean)
  to authenticated;
