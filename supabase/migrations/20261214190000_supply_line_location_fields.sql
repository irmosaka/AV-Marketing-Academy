-- Add shipment identity and declared location fields to operational order lines.
alter table public.supply_order_lines
  add column if not exists shipment_reference text,
  add column if not exists origin_location text,
  add column if not exists current_location text,
  add column if not exists destination_location text;

create index if not exists supply_order_lines_shipment_reference_idx
  on public.supply_order_lines(shipment_reference);
