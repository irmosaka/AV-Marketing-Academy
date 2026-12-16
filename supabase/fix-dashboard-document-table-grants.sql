-- Restore authenticated access to dashboard and document metadata.
-- Row Level Security policies remain the authority for which rows each user can see or change.
begin;

grant select, insert, update, delete on table public.dashboards to authenticated;
grant select, insert, update on table public.documents to authenticated;

commit;
