-- Keep shared specifications and qualifications when their author leaves.
alter table peran.technical_documents
  alter column created_by drop not null,
  drop constraint technical_documents_created_by_fkey,
  add constraint technical_documents_created_by_fkey foreign key (created_by)
    references auth.users(id) on delete set null;
alter table peran.technical_qualifications
  alter column created_by drop not null,
  drop constraint technical_qualifications_created_by_fkey,
  add constraint technical_qualifications_created_by_fkey foreign key (created_by)
    references auth.users(id) on delete set null;
