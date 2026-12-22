import type { TransactionSql } from "postgres";

// Only call with the subject returned by Supabase Auth, never a request parameter.
// The caller owns a dedicated transaction. Both settings expire with it.
export async function myOrganizations(tx: TransactionSql, subject: string) {
  await tx`set local role authenticated`;
  await tx`select set_config('request.jwt.claim.sub', ${subject}, true),
    set_config('request.jwt.claims', ${JSON.stringify({sub:subject, role:"authenticated"})}, true)`;
  return tx`select o.id, o.name, m.role,
      case when p.user_id is not null then json_build_object(
        'language',p.language,'theme',p.theme,'animations',p.animations,'chart',p.chart_mode,'currency',coalesce(p.display_currency,'EUR')
      ) end as preferences,
      (select coalesce(json_agg(f order by f.kind,f.code),'[]'::json) from (
        select 'supplier' as kind,s.code,s.name,s.archived from peran.favorite_suppliers fs
          join peran.suppliers s on s.organization_id=fs.organization_id and s.id=fs.supplier_id
          where fs.organization_id=o.id and fs.user_id=m.user_id
        union all
        select 'item',i.code,i.name,false as archived from peran.favorite_items fi
          join peran.items i on i.organization_id=fi.organization_id and i.id=fi.item_id
          where fi.organization_id=o.id and fi.user_id=m.user_id
      ) f) as favorites
    from peran.memberships m join peran.organizations o on o.id = m.organization_id
    left join peran.user_preferences p on p.organization_id=o.id and p.user_id=m.user_id
    where m.active and m.user_id = (select auth.uid()) and m.user_id = ${subject}::uuid
    order by o.name, o.id`;
}
