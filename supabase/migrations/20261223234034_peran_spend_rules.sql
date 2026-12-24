-- Existing table, protected by RLS. Only allow the new material-group namespace.
grant insert (organization_id,source_profile,source_label,subcategory_id), delete
  on peran.classification_rules to authenticated;
create policy manage_spend_groups on peran.classification_rules for all to authenticated
using (
  source_profile like 'spend:material:%'
  and organization_id <> 'dd08d32b-78fb-4666-a68d-5b63a633c701'
  and organization_id in (select organization_id from peran.memberships
    where active and user_id=(select auth.uid()) and role in ('admin','buyer'))
);
