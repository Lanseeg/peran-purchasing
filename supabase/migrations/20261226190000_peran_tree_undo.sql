create table peran.tree_undo (
 organization_id uuid primary key references peran.organizations(id) on delete cascade,
 actor uuid not null,
 token uuid not null default gen_random_uuid(),
 stamp text not null,
 changes jsonb not null
);
alter table peran.tree_undo enable row level security;
revoke all on peran.tree_undo from public,anon,authenticated;
