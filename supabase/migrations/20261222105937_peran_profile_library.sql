-- 09G.3. Reuse the versioned profile table. Existing import runs keep their original profile.
-- New revisions only. No UPDATE, DELETE or access to order data is granted.
grant insert (organization_id,source_key,report,variant,revision,locale,header_row,column_map,created_by)
  on peran.import_profiles to authenticated;
create policy profile_append on peran.import_profiles for insert to authenticated
  with check (
    created_by=(select auth.uid())
    and organization_id<>'dd08d32b-78fb-4666-a68d-5b63a633c701'::uuid
    and organization_id in (select organization_id from peran.memberships
      where user_id=(select auth.uid()) and active and role in ('admin','buyer'))
    and locale='und' and column_map->>'schema'='peran-profile-1'
    and report in ('orders','book','suppliers','items','receipts')
    and header_row between 1 and 30 and octet_length(column_map::text)<=65536
  );
