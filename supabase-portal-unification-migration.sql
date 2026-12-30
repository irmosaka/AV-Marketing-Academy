-- AV Intelligence portal unification
-- Run after:
-- 1) supabase-market-intelligence-migration.sql
-- 2) supabase-profile-media-migration.sql
-- 3) supabase-price-index-upload-permissions.sql
-- Additive and re-runnable; preserves product price observations and existing document records.

begin;

do $
begin
  if to_regclass('public.market_products') is null then
    raise exception 'ابتدا supabase-market-intelligence-migration.sql را اجرا کنید.';
  end if;
  if to_regprocedure('public.is_price_index_uploader()') is null then
    raise exception 'ابتدا supabase-price-index-upload-permissions.sql را اجرا کنید.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'جدول profiles پیدا نشد؛ مهاجرت پایه سامانه را بررسی کنید.';
  end if;
end;
$;

-- Permit trusted staff to upload standalone interactive HTML documents.
update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct mime_type)
  from unnest(coalesce(allowed_mime_types, array[]::text[]) || array['text/html']) as allowed(mime_type)
)
where id = 'portal-documents';

-- Central image registry for the operational supply-chain visual slots.
create table if not exists public.supply_chain_media (
  id uuid primary key default gen_random_uuid(),
  slot text not null unique check (slot in (
    'port','sea','air','inland','warehouse','production','customs'
  )),
  title text not null,
  file_path text not null,
  public_url text not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists supply_chain_media_updated_idx
  on public.supply_chain_media(updated_at desc);

alter table public.supply_chain_media enable row level security;

drop policy if exists supply_chain_media_read_permission on public.supply_chain_media;
create policy supply_chain_media_read_permission on public.supply_chain_media
for select to authenticated
using (
  public.current_academy_role() = 'admin'
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and (p.can_view_supply_chain = true or p.can_manage_supply_chain = true)
  )
);

drop policy if exists supply_chain_media_manage_permission on public.supply_chain_media;
create policy supply_chain_media_manage_permission on public.supply_chain_media
for all to authenticated
using (
  public.current_academy_role() = 'admin'
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
)
with check (
  public.current_academy_role() = 'admin'
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
);

grant select, insert, update, delete on public.supply_chain_media to authenticated;

-- Market Intelligence: only admins and users with Price Index upload permission
-- may deactivate a product. The product and its complete price/rating history
-- remain in the database; deactivation only sets active=false.
drop policy if exists market_products_authenticated_write on public.market_products;
drop policy if exists market_products_authenticated_insert on public.market_products;
create policy market_products_authenticated_insert on public.market_products
for insert to authenticated
with check (true);

drop policy if exists market_products_uploader_update on public.market_products;
create policy market_products_uploader_update on public.market_products
for update to authenticated
using (public.is_price_index_uploader())
with check (public.is_price_index_uploader());

create or replace function public.deactivate_market_product(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_price_index_uploader() then
    raise exception 'مجوز بارگذاری لیست قیمت برای این حساب فعال نیست.'
      using errcode = '42501';
  end if;

  update public.market_products
  set active = false, updated_at = now()
  where id = p_product_id and active = true;

  if not found then
    raise exception 'محصول فعال موردنظر پیدا نشد یا قبلاً از فهرست خارج شده است.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.deactivate_market_product(uuid) from public;
revoke all on function public.deactivate_market_product(uuid) from anon;
grant execute on function public.deactivate_market_product(uuid) to authenticated;

commit;
