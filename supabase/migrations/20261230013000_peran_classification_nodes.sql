-- Shared recursive identity for purchasing classifications. Keep the legacy FK
-- column names for old exports, undo snapshots and staged import records.
create table peran.classification_nodes (
 organization_id uuid not null,
 id uuid not null,
 parent_id uuid,
 kind text not null check (kind in ('families','categories','subcategories')),
 primary key (organization_id,id),
 foreign key (organization_id,parent_id) references peran.classification_nodes(organization_id,id)
 deferrable initially deferred
);
create index classification_children on peran.classification_nodes(organization_id,parent_id);
alter table peran.classification_nodes enable row level security;
revoke all on peran.classification_nodes from public,anon,authenticated;
grant select on peran.classification_nodes to authenticated;
create policy active_members_read on peran.classification_nodes for select to authenticated using (
 organization_id in (select organization_id from peran.memberships where active and user_id=(select auth.uid()))
);

-- The typed catalog owns names, revisions and archive state. The registry cannot
-- be edited by clients. Its only writers are these triggers and the backfill.
create function peran.sync_classification_node() returns trigger
 language plpgsql security definer set search_path=pg_catalog as $$
declare p uuid;
begin
 if tg_op='DELETE' then
   delete from peran.classification_nodes where organization_id=old.organization_id and id=old.id and kind=tg_table_name;
   return old;
 end if;
 if tg_table_name='categories' then p:=new.family_id;
 elsif tg_table_name='subcategories' then p:=coalesce(new.parent_sub_id,new.category_id);
 end if;
 if tg_op='INSERT' then
   insert into peran.classification_nodes values(new.organization_id,new.id,p,tg_table_name);
 else
   if new.id<>old.id or new.organization_id<>old.organization_id then raise exception 'INVALID_SEGMENT'; end if;
   update peran.classification_nodes set parent_id=p where organization_id=new.organization_id and id=new.id and parent_id is distinct from p;
 end if;
 return new;
end $$;
revoke all on function peran.sync_classification_node() from public,anon,authenticated;
create trigger node_family after insert or update or delete on peran.families for each row execute function peran.sync_classification_node();
create trigger node_category after insert or update or delete on peran.categories for each row execute function peran.sync_classification_node();
create trigger node_sub after insert or update or delete on peran.subcategories for each row execute function peran.sync_classification_node();
insert into peran.classification_nodes
 select organization_id,id,null::uuid,'families' from peran.families
 union all select organization_id,id,family_id,'categories' from peran.categories
 union all select organization_id,id,coalesce(parent_sub_id,category_id),'subcategories' from peran.subcategories;

do $$
declare r record; n int:=0;
begin
 for r in select conrelid::regclass as rel,conname from pg_constraint
   where contype='f' and confrelid='peran.subcategories'::regclass
   and conrelid in ('peran.items'::regclass,'peran.classification_rules'::regclass,'peran.group_destinations'::regclass)
 loop
   execute format('alter table %s drop constraint %I, add constraint %I foreign key (organization_id,subcategory_id) references peran.classification_nodes(organization_id,id)',r.rel,r.conname,r.conname);
   n:=n+1;
 end loop;
 if n<>3 then raise exception 'Unexpected classification constraints'; end if;
end $$;

-- Flatten ancestry once per catalog entry, never per order line.
create view peran.classification_targets with (security_invoker=true) as
 select f.organization_id,f.id,f.name,f.revision,f.archived,f.id family_id,null::uuid category_id
 from peran.families f
 union all select c.organization_id,c.id,c.name,c.revision,c.archived or f.archived,f.id,c.id
 from peran.categories c join peran.families f on (f.organization_id,f.id)=(c.organization_id,c.family_id)
 union all select s.organization_id,s.id,s.name,s.revision,s.archived or c.archived or f.archived,f.id,c.id
 from peran.subcategories s join peran.categories c on (c.organization_id,c.id)=(s.organization_id,s.category_id)
 join peran.families f on (f.organization_id,f.id)=(c.organization_id,c.family_id);
revoke all on peran.classification_targets from public,anon,authenticated;
grant select on peran.classification_targets to authenticated;
