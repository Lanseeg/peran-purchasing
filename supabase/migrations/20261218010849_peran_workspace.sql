-- 07D.2 • Empty development workspace. No account or privilege assignment here.
-- Fail closed on conflicts, including a previous organization of the same name.
do $workspace$
begin
  if exists (select from peran.organizations where lower(btrim(name))='peran purchasing') then
    raise exception 'Peran Purchasing already exists. Inspect before continuing.';
  end if;
  insert into peran.organizations(id,name)
    values ('b623f729-256f-4ebb-9442-7f70307a19cb','Peran Purchasing');
end;
$workspace$;
