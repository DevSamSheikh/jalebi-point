-- Jalebi Point daily closing records.
--
-- One record per Asia/Karachi business date. The owner can close the same date
-- again (upsert on closing_date) to correct the cash count or totals.

create table public.daily_closings (
  id bigint generated always as identity primary key,
  closing_date date not null,
  total_sales numeric(12, 2) not null,
  total_orders integer not null,
  served_orders integer not null,
  pending_orders integer not null,
  cancelled_orders integer not null,
  total_expenses numeric(12, 2) not null,
  net_profit numeric(12, 2) not null,
  opening_cash numeric(12, 2) not null default 0,
  counted_cash numeric(12, 2) not null default 0,
  difference numeric(12, 2) not null default 0,
  closed_at timestamptz not null default now(),
  constraint daily_closings_date_unique unique (closing_date),
  constraint daily_closings_sales_check check (total_sales >= 0),
  constraint daily_closings_expenses_check check (total_expenses >= 0),
  constraint daily_closings_counts_check check (
    total_orders >= 0
    and served_orders >= 0
    and pending_orders >= 0
    and cancelled_orders >= 0
  ),
  constraint daily_closings_cash_check check (opening_cash >= 0 and counted_cash >= 0)
);

grant usage on schema public to authenticated;

grant select, insert, update, delete
on table public.daily_closings
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

alter table public.daily_closings enable row level security;

create policy "Authenticated users can manage daily closings"
  on public.daily_closings
  for all
  to authenticated
  using (true)
  with check (true);
