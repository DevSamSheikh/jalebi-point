-- Jalebi Point initial shop schema.
--
-- Run this file in the Supabase SQL editor (Dashboard -> SQL Editor -> New
-- query), or apply it with the Supabase CLI (`supabase db push`).
--
-- Money is stored as numeric(12, 2) in Pakistani Rupees. Quantities are stored
-- as numeric(10, 3) so weights such as 0.250 kg can be recorded. A "plate"
-- quantity must still be a whole number; the create_order function enforces it.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.products (
  id bigint generated always as identity primary key,
  name text not null,
  price numeric(12, 2) not null,
  price_type text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint products_name_unique unique (name),
  constraint products_price_check check (price >= 0),
  constraint products_price_type_check check (price_type in ('kg', 'plate'))
);

create table public.orders (
  id bigint generated always as identity primary key,
  token_number integer not null,
  order_date date not null default ((now() at time zone 'Asia/Karachi')::date),
  total_amount numeric(12, 2) not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  served_at timestamptz,
  constraint orders_token_number_check check (token_number > 0),
  constraint orders_total_amount_check check (total_amount >= 0),
  constraint orders_status_check check (status in ('pending', 'served', 'cancelled')),
  constraint orders_order_date_token_number_unique unique (order_date, token_number)
);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  product_name text not null,
  price_type text not null,
  unit_price numeric(12, 2) not null,
  quantity numeric(10, 3) not null,
  line_total numeric(12, 2) not null,
  constraint order_items_price_type_check check (price_type in ('kg', 'plate')),
  constraint order_items_unit_price_check check (unit_price >= 0),
  constraint order_items_quantity_check check (quantity > 0),
  constraint order_items_line_total_check check (line_total >= 0)
);

create index order_items_order_id_idx on public.order_items (order_id);

create table public.expenses (
  id bigint generated always as identity primary key,
  title text not null,
  amount numeric(12, 2) not null,
  category text not null,
  expense_date date not null default ((now() at time zone 'Asia/Karachi')::date),
  created_at timestamptz not null default now(),
  constraint expenses_amount_check check (amount >= 0)
);

create index expenses_expense_date_idx on public.expenses (expense_date desc);

create table public.settings (
  id smallint primary key default 1,
  shop_name text not null,
  currency_symbol text not null,
  token_prefix text not null,
  constraint settings_single_row_check check (id = 1)
);

-- ---------------------------------------------------------------------------
-- Create an order and its items atomically
-- ---------------------------------------------------------------------------
--
-- p_items must be a JSON array of objects:
--   [
--     {
--       "product_name": "Jalebi",
--       "price_type": "kg",
--       "unit_price": 800,
--       "quantity": 0.5
--     }
--   ]
--
-- The token number starts at 1 for each Asia/Karachi day. An advisory
-- transaction lock serialises token allocation per day, and the unique
-- constraint on (order_date, token_number) is the final safety net.
-- The function is SECURITY INVOKER, so the caller's RLS policies still apply.

create or replace function public.create_order(p_items jsonb)
returns public.orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.orders;
  v_order_date date := (now() at time zone 'Asia/Karachi')::date;
  v_token_number integer;
  v_total numeric(12, 2) := 0;
  v_item jsonb;
  v_product_name text;
  v_price_type text;
  v_unit_price numeric(12, 2);
  v_quantity numeric(10, 3);
begin
  if p_items is null
    or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0
  then
    raise exception 'Order must contain at least one item.'
      using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Each order item must be a JSON object.'
        using errcode = '22023';
    end if;

    v_product_name := btrim(coalesce(v_item ->> 'product_name', ''));
    if v_product_name = '' then
      raise exception 'Each order item needs a product_name.'
        using errcode = '22023';
    end if;

    v_price_type := v_item ->> 'price_type';
    if v_price_type is null or v_price_type not in ('kg', 'plate') then
      raise exception 'price_type must be either ''kg'' or ''plate''.'
        using errcode = '22023';
    end if;

    if v_item ->> 'unit_price' is null then
      raise exception 'Each order item needs a unit_price.'
        using errcode = '22023';
    end if;
    v_unit_price := (v_item ->> 'unit_price')::numeric(12, 2);
    if v_unit_price < 0 then
      raise exception 'unit_price cannot be negative.'
        using errcode = '22023';
    end if;

    if v_item ->> 'quantity' is null then
      raise exception 'Each order item needs a quantity.'
        using errcode = '22023';
    end if;
    v_quantity := (v_item ->> 'quantity')::numeric(10, 3);
    if v_quantity <= 0 then
      raise exception 'quantity must be greater than zero.'
        using errcode = '22023';
    end if;
    if v_price_type = 'plate' and v_quantity <> trunc(v_quantity) then
      raise exception 'Plate quantities must be whole numbers.'
        using errcode = '22023';
    end if;

    v_total := v_total + round(v_unit_price * v_quantity, 2);
  end loop;

  -- Serialise token allocation for this order date. The lock is released
  -- automatically when the transaction commits or rolls back.
  perform pg_advisory_xact_lock(742031, hashtext(v_order_date::text));

  select coalesce(max(token_number), 0) + 1
  into v_token_number
  from public.orders
  where order_date = v_order_date;

  insert into public.orders (token_number, order_date, total_amount, status)
  values (v_token_number, v_order_date, v_total, 'pending')
  returning * into v_order;

  insert into public.order_items (
    order_id,
    product_name,
    price_type,
    unit_price,
    quantity,
    line_total
  )
  select
    v_order.id,
    btrim(item ->> 'product_name'),
    item ->> 'price_type',
    (item ->> 'unit_price')::numeric(12, 2),
    (item ->> 'quantity')::numeric(10, 3),
    round(
      ((item ->> 'unit_price')::numeric(12, 2)) *
      ((item ->> 'quantity')::numeric(10, 3)),
      2
    )
  from jsonb_array_elements(p_items) as item;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;

grant select, insert, update, delete
on table
  public.products,
  public.orders,
  public.order_items,
  public.expenses,
  public.settings
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

revoke all on function public.create_order(jsonb) from public;
grant execute on function public.create_order(jsonb) to authenticated;
grant execute on function public.create_order(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.expenses enable row level security;
alter table public.settings enable row level security;

create policy "Authenticated users can manage products"
  on public.products
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can manage orders"
  on public.orders
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can manage order items"
  on public.order_items
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can manage expenses"
  on public.expenses
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can manage settings"
  on public.settings
  for all
  to authenticated
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- Starter data
-- ---------------------------------------------------------------------------

insert into public.settings (id, shop_name, currency_symbol, token_prefix)
values (1, 'Jalebi Point', 'Rs', 'T-')
on conflict (id) do nothing;

insert into public.products (name, price, price_type)
values
  ('Jalebi', 800.00, 'kg'),
  ('Doodh Jalebi', 900.00, 'kg'),
  ('Gulab Jamun', 1200.00, 'kg'),
  ('Halwa', 700.00, 'kg')
on conflict (name) do nothing;
