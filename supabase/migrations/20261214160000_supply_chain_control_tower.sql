-- AV Intelligence | Supply Chain Control Tower
-- Apply this migration in Supabase SQL Editor AFTER profile supply permissions exist.
-- Operational stages are normalized; source_status preserves the original source wording.

create table if not exists public.supply_shipments (
  id uuid primary key default gen_random_uuid(),
  shipment_reference text,
  supplier_name text,
  origin_port text,
  destination_port text,
  container_numbers text[] not null default '{}',
  vessel_name text,
  voyage_number text,
  transport_mode text check (transport_mode is null or transport_mode in ('sea','air','road','rail','multimodal')),
  etd date,
  eta date,
  actual_departure date,
  actual_arrival date,
  customs_status text,
  inland_mode text,
  destination_warehouse text,
  notes text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supply_order_lines (
  id uuid primary key default gen_random_uuid(),
  model_code text not null,
  product_name text not null,
  brand text,
  supplier_name text,
  order_reference text,
  order_group text,
  order_date date,
  quantity integer not null check (quantity > 0),
  source_status text not null default '',
  stage text not null default 'awaiting_action' check (stage in (
    'awaiting_action','production_plan','in_production','production_complete',
    'origin_yard','on_board','in_transit','iran_port','customs','released',
    'inland_transport','delivered'
  )),
  shipment_id uuid references public.supply_shipments(id) on delete set null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supply_status_history (
  id uuid primary key default gen_random_uuid(),
  order_line_id uuid not null references public.supply_order_lines(id) on delete cascade,
  from_stage text,
  to_stage text not null check (to_stage in (
    'awaiting_action','production_plan','in_production','production_complete',
    'origin_yard','on_board','in_transit','iran_port','customs','released',
    'inland_transport','delivered'
  )),
  note text not null default '',
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);

create index if not exists supply_order_lines_stage_idx on public.supply_order_lines(stage);
create index if not exists supply_order_lines_model_idx on public.supply_order_lines(model_code);
create index if not exists supply_order_lines_shipment_idx on public.supply_order_lines(shipment_id);
create index if not exists supply_status_history_order_idx on public.supply_status_history(order_line_id,changed_at desc);
create index if not exists supply_shipments_reference_idx on public.supply_shipments(shipment_reference);

alter table public.supply_shipments enable row level security;
alter table public.supply_order_lines enable row level security;
alter table public.supply_status_history enable row level security;

drop policy if exists "supply shipments view permission" on public.supply_shipments;
create policy "supply shipments view permission" on public.supply_shipments
for select to authenticated using (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_view_supply_chain = true
  )
);
drop policy if exists "supply shipments manage permission" on public.supply_shipments;
create policy "supply shipments manage permission" on public.supply_shipments
for all to authenticated using (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
) with check (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
);

drop policy if exists "supply order lines view permission" on public.supply_order_lines;
create policy "supply order lines view permission" on public.supply_order_lines
for select to authenticated using (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_view_supply_chain = true
  )
);
drop policy if exists "supply order lines manage permission" on public.supply_order_lines;
create policy "supply order lines manage permission" on public.supply_order_lines
for all to authenticated using (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
) with check (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_manage_supply_chain = true
  )
);

drop policy if exists "supply history view permission" on public.supply_status_history;
create policy "supply history view permission" on public.supply_status_history
for select to authenticated using (
  public.current_academy_role() = 'admin' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.can_view_supply_chain = true
  )
);
drop policy if exists "supply history insert permission" on public.supply_status_history;
create policy "supply history insert permission" on public.supply_status_history
for insert to authenticated with check (
  changed_by = auth.uid() and (
    public.current_academy_role() = 'admin' or exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.can_manage_supply_chain = true
    )
  )
);

grant select, insert, update, delete on public.supply_shipments to authenticated;
grant select, insert, update, delete on public.supply_order_lines to authenticated;
grant select, insert on public.supply_status_history to authenticated;

create or replace function public.touch_supply_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists supply_shipments_touch_updated_at on public.supply_shipments;
create trigger supply_shipments_touch_updated_at before update on public.supply_shipments
for each row execute function public.touch_supply_updated_at();
drop trigger if exists supply_order_lines_touch_updated_at on public.supply_order_lines;
create trigger supply_order_lines_touch_updated_at before update on public.supply_order_lines
for each row execute function public.touch_supply_updated_at();

-- Every initial stage and stage transition is audited in the same transaction.
create or replace function public.audit_supply_order_line_stage()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.supply_status_history(order_line_id,from_stage,to_stage,note,changed_by)
    values (new.id,null,new.stage,'ثبت اولیه ردیف سفارش',auth.uid());
  elsif new.stage is distinct from old.stage then
    insert into public.supply_status_history(order_line_id,from_stage,to_stage,note,changed_by)
    values (new.id,old.stage,new.stage,'به‌روزرسانی مرحله',auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists supply_order_line_stage_audit on public.supply_order_lines;
create trigger supply_order_line_stage_audit
after insert or update of stage on public.supply_order_lines
for each row execute function public.audit_supply_order_line_stage();
