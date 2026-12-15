-- AV Price Intelligence: authenticated collaborative price dashboard
create extension if not exists pgcrypto;

create table if not exists public.price_brands (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);

create table if not exists public.price_products (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null references public.price_brands(id) on delete restrict,
 model text not null,
 size text not null,
 technology text not null,
 active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (brand_id, model, size, technology)
);
create index if not exists price_products_size_tech_idx on public.price_products(size, technology);

create table if not exists public.price_entries (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.price_products(id) on delete cascade,
 list_type text not null check (list_type in ('company','market')),
 amount numeric(18,2) check (amount is null or amount >= 0),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),
 unique(product_id, list_type)
);
create index if not exists price_entries_updated_idx on public.price_entries(updated_at desc);

create table if not exists public.price_change_history (
 id bigint generated always as identity primary key,
 product_id uuid not null references public.price_products(id) on delete cascade,
 list_type text not null check (list_type in ('company','market')),
 old_amount numeric(18,2),
 new_amount numeric(18,2),
 changed_by uuid references auth.users(id) on delete set null,
 changed_by_name text,
 changed_at timestamptz not null default now()
);
alter table public.price_change_history add column if not exists changed_by_name text;
create index if not exists price_history_product_idx on public.price_change_history(product_id, changed_at desc);

create or replace function public.log_price_entry_change()
returns trigger language plpgsql security definer set search_path = public
as $$
declare actor_name text;
begin
 select display_name into actor_name from public.profiles where id = auth.uid();
 if tg_op = 'INSERT' then
   if new.amount is not null then
     insert into public.price_change_history(product_id,list_type,old_amount,new_amount,changed_by,changed_by_name)
     values(new.product_id,new.list_type,null,new.amount,auth.uid(),actor_name);
   end if;
   new.updated_at := now();
   new.updated_by := auth.uid();
   return new;
 elsif tg_op = 'UPDATE' then
   if new.amount is distinct from old.amount then
     insert into public.price_change_history(product_id,list_type,old_amount,new_amount,changed_by,changed_by_name)
     values(new.product_id,new.list_type,old.amount,new.amount,auth.uid(),actor_name);
   end if;
   new.updated_at := now();
   new.updated_by := auth.uid();
   return new;
 end if;
 return new;
end $$;

drop trigger if exists price_entry_audit on public.price_entries;
create trigger price_entry_audit before insert or update on public.price_entries
for each row execute function public.log_price_entry_change();

create or replace function public.touch_price_product()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists price_product_touch on public.price_products;
create trigger price_product_touch before update on public.price_products
for each row execute function public.touch_price_product();

alter table public.price_brands enable row level security;
alter table public.price_products enable row level security;
alter table public.price_entries enable row level security;
alter table public.price_change_history enable row level security;

grant select, insert, update, delete on public.price_brands, public.price_products, public.price_entries to authenticated;
grant select on public.price_change_history to authenticated;

drop policy if exists price_brands_authenticated_all on public.price_brands;
create policy price_brands_authenticated_all on public.price_brands
for all to authenticated using (true) with check (true);

drop policy if exists price_products_authenticated_all on public.price_products;
create policy price_products_authenticated_all on public.price_products
for all to authenticated using (true) with check (true);

drop policy if exists price_entries_authenticated_all on public.price_entries;
create policy price_entries_authenticated_all on public.price_entries
for all to authenticated using (true) with check (true);

drop policy if exists price_history_authenticated_read on public.price_change_history;
create policy price_history_authenticated_read on public.price_change_history
for select to authenticated using (true);

-- Enable realtime updates for connected authenticated clients.
do $$
begin
 if not exists (
   select 1 from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'price_entries'
 ) then alter publication supabase_realtime add table public.price_entries; end if;
 if not exists (
   select 1 from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'price_products'
 ) then alter publication supabase_realtime add table public.price_products; end if;
 if not exists (
   select 1 from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'price_brands'
 ) then alter publication supabase_realtime add table public.price_brands; end if;
end $$;
