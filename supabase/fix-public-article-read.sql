-- Allow public reading of published knowledge-base articles only.
-- Drafts, reviews and archived articles remain private.
begin;

grant select on table public.articles to anon, authenticated;

drop policy if exists articles_read_published_public on public.articles;
create policy articles_read_published_public
on public.articles
for select
to anon
using (status = 'published');

commit;
