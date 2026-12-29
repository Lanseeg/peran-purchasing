create table peran.group_destinations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references peran.organizations(id),
  source_key text not null check (btrim(source_key)<>'' and source_key=upper(source_key)),
  group_code text not null check (btrim(group_code)<>''),
  subcategory_id uuid not null,
  curated boolean not null default false,
  unique (organization_id,source_key,group_code),
  foreign key (organization_id,subcategory_id) references peran.subcategories(organization_id,id)
);
create index destination_leaf on peran.group_destinations(organization_id,subcategory_id);
alter table peran.group_destinations enable row level security;
revoke all on peran.group_destinations from public,anon,authenticated;
grant select,insert(organization_id,source_key,group_code,subcategory_id,curated),
  update(subcategory_id,curated) on peran.group_destinations to authenticated;
create policy read_destinations on peran.group_destinations for select to authenticated using (
  organization_id in (select organization_id from peran.memberships where user_id=(select auth.uid()) and active)
);
create policy write_destinations on peran.group_destinations for all to authenticated using (
  organization_id<>'dd08d32b-78fb-4666-a68d-5b63a633c701' and organization_id in (
    select organization_id from peran.memberships where user_id=(select auth.uid()) and active and role in ('admin','buyer'))
);
-- Existing manage_spend_groups policy restricts writes to buyers/admins.
grant update(subcategory_id) on peran.classification_rules to authenticated;

-- Recover the original generated group code, never infer from a renamed label.
with evidence as (
  select j.organization_id,r.source_key,(e->>'after')::jsonb->>'name' as group_code,s.id
  from peran.import_journal j
  join peran.import_runs r on r.organization_id=j.organization_id and r.id=j.run_id
  cross join lateral jsonb_array_elements(j.changes) e
  join peran.subcategories s on s.organization_id=j.organization_id and s.id=(e->>'id')::uuid
  where r.status='applied' and j.reversed_at is null and e->>'table'='subcategories'
    and e->>'before' is null and r.source_key=upper(r.source_key)
)
insert into peran.group_destinations(organization_id,source_key,group_code,subcategory_id)
select organization_id,source_key,group_code,min(id::text)::uuid from evidence
where btrim(group_code)<>'' group by organization_id,source_key,group_code
having count(distinct id)=1;
