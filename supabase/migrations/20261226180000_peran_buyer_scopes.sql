create table peran.buyer_scopes (
  organization_id uuid not null references peran.organizations(id) on delete cascade,
  family_id uuid,
  user_id uuid not null,
  foreign key (organization_id,family_id) references peran.families(organization_id,id) on delete cascade,
  foreign key (organization_id,user_id) references peran.memberships(organization_id,user_id) on delete cascade,
  unique nulls not distinct (organization_id,family_id,user_id)
);
alter table peran.buyer_scopes enable row level security;
revoke all on peran.buyer_scopes from public,anon,authenticated;
