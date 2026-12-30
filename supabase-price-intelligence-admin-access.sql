-- AV Price Intelligence: role-based database access
-- Run this AFTER the two existing price intelligence SQL migrations.
-- All authenticated portal users can read. Only profiles.role = 'admin' can mutate.
-- The audit history remains read-only through client roles.

begin;

create or replace function public.is_price_intelligence_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

revoke all on function public.is_price_intelligence_admin() from public;
revoke all on function public.is_price_intelligence_admin() from anon;
grant execute on function public.is_price_intelligence_admin() to authenticated;

drop policy if exists price_brands_authenticated_all on public.price_brands;
drop policy if exists price_products_authenticated_all on public.price_products;
drop policy if exists price_entries_authenticated_all on public.price_entries;
drop policy if exists price_import_batches_authenticated_all on public.price_import_batches;
drop policy if exists price_import_entries_authenticated_all on public.price_import_entries;

drop policy if exists price_brands_authenticated_read on public.price_brands;
create policy price_brands_authenticated_read on public.price_brands for select to authenticated using (true);
drop policy if exists price_products_authenticated_read on public.price_products;
create policy price_products_authenticated_read on public.price_products for select to authenticated using (true);
drop policy if exists price_entries_authenticated_read on public.price_entries;
create policy price_entries_authenticated_read on public.price_entries for select to authenticated using (true);
drop policy if exists price_import_batches_authenticated_read on public.price_import_batches;
create policy price_import_batches_authenticated_read on public.price_import_batches for select to authenticated using (true);
drop policy if exists price_import_entries_authenticated_read on public.price_import_entries;
create policy price_import_entries_authenticated_read on public.price_import_entries for select to authenticated using (true);
drop policy if exists price_history_authenticated_read on public.price_change_history;
create policy price_history_authenticated_read on public.price_change_history for select to authenticated using (true);

drop policy if exists price_brands_admin_all on public.price_brands;
create policy price_brands_admin_all on public.price_brands for all to authenticated
  using (public.is_price_intelligence_admin()) with check (public.is_price_intelligence_admin());
drop policy if exists price_products_admin_all on public.price_products;
create policy price_products_admin_all on public.price_products for all to authenticated
  using (public.is_price_intelligence_admin()) with check (public.is_price_intelligence_admin());
drop policy if exists price_entries_admin_all on public.price_entries;
create policy price_entries_admin_all on public.price_entries for all to authenticated
  using (public.is_price_intelligence_admin()) with check (public.is_price_intelligence_admin());
drop policy if exists price_import_batches_admin_all on public.price_import_batches;
create policy price_import_batches_admin_all on public.price_import_batches for all to authenticated
  using (public.is_price_intelligence_admin()) with check (public.is_price_intelligence_admin());
drop policy if exists price_import_entries_admin_all on public.price_import_entries;
create policy price_import_entries_admin_all on public.price_import_entries for all to authenticated
  using (public.is_price_intelligence_admin()) with check (public.is_price_intelligence_admin());

-- Keep price history immutable to authenticated clients.
revoke insert, update, delete on public.price_change_history from authenticated;

commit;
