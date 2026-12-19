-- 08E. Preserve all IDs and links. Only names may change.
do $segmentation$
declare
  target text;
  parent_column text;
  allowed text := $policy$
    organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (select m.organization_id from peran.memberships m
      where m.user_id = (select auth.uid()) and m.active and m.role in ('admin','buyer'))
  $policy$;
  valid_name text := $policy$
    length(name) between 1 and 200 and name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  $policy$;
begin
  foreach target in array array['families','categories','subcategories'] loop
    parent_column := case target when 'categories' then ',family_id'
      when 'subcategories' then ',category_id' else '' end;
    execute format('alter table peran.%I add column revision integer not null default 1',target);
    -- 08B trigger increments only the shared revision field.
    execute format('create trigger segment_revision before update on peran.%I
      for each row execute function peran.bump_supplier_revision()',target);
    execute format('grant insert (organization_id,name%s), update (name)
      on peran.%I to authenticated',parent_column,target);
    execute format('create policy segment_create on peran.%I for insert to authenticated
      with check ((%s) and (%s))',target,allowed,valid_name);
    execute format('create policy segment_rename on peran.%I for update to authenticated
      using (%s) with check ((%s) and (%s))',target,allowed,allowed,valid_name);
  end loop;
end
$segmentation$;
