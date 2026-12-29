-- Existing category_id stays the reporting and ERP anchor.
alter table peran.subcategories add column parent_sub_id uuid,
  add constraint sub_parent_org foreign key (organization_id,parent_sub_id)
    references peran.subcategories(organization_id,id) deferrable initially deferred;
create index sub_parent_tree on peran.subcategories(organization_id,parent_sub_id)
  where parent_sub_id is not null;
grant insert(parent_sub_id),update(parent_sub_id) on peran.subcategories to authenticated;

-- Validate the final state, including multi-row moves and undo.
create function peran.check_sub_tree() returns trigger language plpgsql
set search_path = pg_catalog,peran as $$
declare bad boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('segments:' || new.organization_id::text,0));
  with recursive ancestors(id,parent_sub_id,category_id,archived,path,cycle) as (
    select s.id,s.parent_sub_id,s.category_id,s.archived,array[s.id],false
    from peran.subcategories s where s.organization_id=new.organization_id and s.id=new.id
    union all
    select s.id,s.parent_sub_id,s.category_id,s.archived,a.path||s.id,s.id=any(a.path)
    from ancestors a join peran.subcategories s on s.organization_id=new.organization_id and s.id=a.parent_sub_id
    where not a.cycle
  )
  select exists(select from ancestors a join ancestors root on root.id=new.id
    where a.cycle or a.category_id<>root.category_id or (a.archived and not root.archived))
    or exists(select from peran.subcategories s join peran.subcategories p
    on p.organization_id=s.organization_id and p.id=s.parent_sub_id
    where p.organization_id=new.organization_id and p.id=new.id and
      (p.category_id<>s.category_id or (p.archived and not s.archived))) into bad;
  if bad then raise exception 'INVALID_SEGMENT' using errcode='23514'; end if;
  return null;
end $$;
revoke all on function peran.check_sub_tree() from public;
create constraint trigger sub_tree_guard after insert or update of parent_sub_id,category_id,archived
on peran.subcategories deferrable initially deferred for each row execute function peran.check_sub_tree();
