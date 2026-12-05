-- Jalebi Point offline token sync.
--
-- Generate Token now saves orders on the device first and pushes them later,
-- so orders.id and order_items.id become client-generated UUIDs. A device_code
-- column lets each till use its own token range, and sync_order() inserts an
-- order and its items idempotently so queue retries never duplicate rows.

-- ---------------------------------------------------------------------------
-- orders.id: bigint identity -> uuid
-- ---------------------------------------------------------------------------

alter table public.orders add column id_new uuid;
update public.orders set id_new = gen_random_uuid();

alter table public.order_items add column order_id_new uuid;
update public.order_items item
set order_id_new = order_row.id_new
from public.orders order_row
where item.order_id = order_row.id;

alter table public.order_items drop constraint order_items_order_id_fkey;
alter table public.order_items drop column order_id;
alter table public.order_items rename column order_id_new to order_id;
alter table public.order_items alter column order_id set not null;

alter table public.orders drop constraint orders_pkey;
alter table public.orders drop column id;
alter table public.orders rename column id_new to id;
alter table public.orders alter column id set not null;
alter table public.orders alter column id set default gen_random_uuid();
alter table public.orders add primary key (id);

alter table public.order_items
  add constraint order_items_order_id_fkey
  foreign key (order_id) references public.orders (id) on delete cascade;

create index order_items_order_id_idx on public.order_items (order_id);

-- ---------------------------------------------------------------------------
-- order_items.id: bigint identity -> uuid, plus a position for display order
-- ---------------------------------------------------------------------------

alter table public.order_items add column id_new uuid;
update public.order_items set id_new = gen_random_uuid();

alter table public.order_items add column position integer not null default 0;

with ranked as (
  select
    id_new,
    row_number() over (partition by order_id order by id) - 1 as pos
  from public.order_items
)
update public.order_items item
set position = ranked.pos
from ranked
where item.id_new = ranked.id_new;

alter table public.order_items drop constraint order_items_pkey;
alter table public.order_items drop column id;
alter table public.order_items rename column id_new to id;
alter table public.order_items alter column id set not null;
alter table public.order_items alter column id set default gen_random_uuid();
alter table public.order_items add primary key (id);

-- ---------------------------------------------------------------------------
-- device_code + per-device token uniqueness
-- ---------------------------------------------------------------------------

alter table public.orders add column device_code text;

alter table public.orders
  drop constraint orders_order_date_token_number_unique;

alter table public.orders
  add constraint orders_order_date_device_token_unique
  unique nulls not distinct (order_date, device_code, token_number);

-- ---------------------------------------------------------------------------
-- sync_order: idempotent push of a locally created order
-- ---------------------------------------------------------------------------
--
-- p_order is a JSON object:
--   {
--     "id": "<uuid>",
--     "token_number": 12,
--     "order_date": "2026-12-05",
--     "device_code": "A",
--     "status": "pending",
--     "created_at": "2026-12-05T10:00:00.000Z",
--     "served_at": null
--   }
--
-- p_items is a JSON array of order line objects:
--   [
--     {
--       "id": "<uuid>",
--       "product_name": "Jalebi",
--       "price_type": "kg",
--       "unit_price": 800,
--       "quantity": 0.5,
--       "position": 0
--     }
--   ]
--
-- Both inserts use ON CONFLICT DO NOTHING on the client-generated UUIDs, so a
-- retried sync returns the existing rows instead of duplicating them. Line
-- totals and the order total are recomputed here exactly like create_order.
-- The function is SECURITY INVOKER, so the caller's RLS policies still apply.

create or replace function public.sync_order(p_order jsonb, p_items jsonb)
returns public.orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.orders;
  v_order_id uuid;
  v_item jsonb;
  v_product_name text;
  v_price_type text;
  v_unit_price numeric(12, 2);
  v_quantity numeric(10, 3);
  v_total numeric(12, 2) := 0;
begin
  if p_order is null or jsonb_typeof(p_order) <> 'object' then
    raise exception 'Order payload must be a JSON object.'
      using errcode = '22023';
  end if;

  if p_order ->> 'id' is null then
    raise exception 'Order payload needs an id.'
      using errcode = '22023';
  end if;
  v_order_id := (p_order ->> 'id')::uuid;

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

    v_total := v_total + round(v_unit_price * v_quantity, 0);
  end loop;

  insert into public.orders (
    id,
    token_number,
    order_date,
    total_amount,
    status,
    device_code,
    created_at,
    served_at
  )
  values (
    v_order_id,
    (p_order ->> 'token_number')::integer,
    coalesce(
      nullif(p_order ->> 'order_date', '')::date,
      (now() at time zone 'Asia/Karachi')::date
    ),
    v_total,
    coalesce(nullif(p_order ->> 'status', ''), 'pending'),
    nullif(btrim(coalesce(p_order ->> 'device_code', '')), ''),
    coalesce((p_order ->> 'created_at')::timestamptz, now()),
    (p_order ->> 'served_at')::timestamptz
  )
  on conflict (id) do nothing
  returning * into v_order;

  -- A retry finds the order already stored; fetch it so items still sync.
  if v_order.id is null then
    select * into v_order from public.orders where id = v_order_id;
  end if;

  if v_order.id is null then
    raise exception 'Could not store the order.'
      using errcode = 'XX000';
  end if;

  insert into public.order_items (
    id,
    order_id,
    product_name,
    price_type,
    unit_price,
    quantity,
    line_total,
    position
  )
  select
    coalesce((item ->> 'id')::uuid, gen_random_uuid()),
    v_order.id,
    btrim(item ->> 'product_name'),
    item ->> 'price_type',
    (item ->> 'unit_price')::numeric(12, 2),
    (item ->> 'quantity')::numeric(10, 3),
    round(
      ((item ->> 'unit_price')::numeric(12, 2)) *
      ((item ->> 'quantity')::numeric(10, 3)),
      0
    ),
    coalesce((item ->> 'position')::integer, 0)
  from jsonb_array_elements(p_items) as item
  on conflict (id) do nothing;

  return v_order;
end;
$$;

revoke all on function public.sync_order(jsonb, jsonb) from public;
grant execute on function public.sync_order(jsonb, jsonb) to authenticated;
grant execute on function public.sync_order(jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- create_order: keep it working and give its items a position too
-- ---------------------------------------------------------------------------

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

    v_total := v_total + round(v_unit_price * v_quantity, 0);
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
    line_total,
    position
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
      0
    ),
    (ord - 1)::integer
  from jsonb_array_elements(p_items) with ordinality as t(item, ord);

  return v_order;
end;
$$;
