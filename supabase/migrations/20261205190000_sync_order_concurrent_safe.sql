-- Make sync_order safe against concurrent syncs by handling unique_violation
-- When two devices sync the same token simultaneously, one will succeed and
-- the other will get a unique_violation. Catch this and retry with token_conflict = true.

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
  v_insert_item jsonb;
  v_product_name text;
  v_price_type text;
  v_unit_price numeric(12, 2);
  v_quantity numeric(10, 3);
  v_total numeric(12, 2) := 0;
  v_order_date date;
  v_device_code text;
  v_token_number integer;
  v_token_conflict boolean := false;
  v_existing_order public.orders;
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

  v_order_date := coalesce(
    nullif(p_order ->> 'order_date', '')::date,
    (now() at time zone 'Asia/Karachi')::date
  );
  v_device_code := nullif(btrim(coalesce(p_order ->> 'device_code', '')), '');
  v_token_number := (p_order ->> 'token_number')::integer;

  -- First, check if this order UUID already exists (idempotent retry)
  select * into v_order from public.orders where id = v_order_id;
  if v_order.id is not null then
    -- Order already synced, return it (idempotent)
    return v_order;
  end if;

  -- Check if another order with same (order_date, device_code, token_number) exists
  -- and is not already a conflict
  select * into v_existing_order
  from public.orders
  where order_date = v_order_date
    and device_code is not distinct from v_device_code
    and token_number = v_token_number
    and token_conflict = false;

  if v_existing_order.id is not null then
    -- Token clash: save the order anyway with conflict flag
    v_token_conflict := true;
  end if;

  -- Insert the order with conflict flag if needed
  -- Use exception handler to catch unique_violation from concurrent syncs
  begin
    insert into public.orders (
      id,
      token_number,
      order_date,
      total_amount,
      status,
      device_code,
      order_type,
      token_conflict,
      created_at,
      served_at
    )
    values (
      v_order_id,
      v_token_number,
      v_order_date,
      v_total,
      coalesce(nullif(p_order ->> 'status', ''), 'pending'),
      v_device_code,
      coalesce(nullif(p_order ->> 'order_type', ''), 'takeaway'),
      v_token_conflict,
      coalesce((p_order ->> 'created_at')::timestamptz, now()),
      (p_order ->> 'served_at')::timestamptz
    )
    returning * into v_order;
  exception
    when unique_violation then
      -- Concurrent sync detected: another device inserted the same token first
      -- Retry with token_conflict = true
      v_token_conflict := true;
      insert into public.orders (
        id,
        token_number,
        order_date,
        total_amount,
        status,
        device_code,
        order_type,
        token_conflict,
        created_at,
        served_at
      )
      values (
        v_order_id,
        v_token_number,
        v_order_date,
        v_total,
        coalesce(nullif(p_order ->> 'status', ''), 'pending'),
        v_device_code,
        coalesce(nullif(p_order ->> 'order_type', ''), 'takeaway'),
        v_token_conflict,
        coalesce((p_order ->> 'created_at')::timestamptz, now()),
        (p_order ->> 'served_at')::timestamptz
      )
      returning * into v_order;
  end;

  -- Insert order items
  for v_insert_item in select * from jsonb_array_elements(p_items)
  loop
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
    values (
      coalesce((v_insert_item ->> 'id')::uuid, gen_random_uuid()),
      v_order_id,
      btrim(v_insert_item ->> 'product_name'),
      v_insert_item ->> 'price_type',
      (v_insert_item ->> 'unit_price')::numeric(12, 2),
      (v_insert_item ->> 'quantity')::numeric(10, 3),
      round((v_insert_item ->> 'unit_price')::numeric(12, 2) * (v_insert_item ->> 'quantity')::numeric(10, 3), 0),
      coalesce((v_insert_item ->> 'position')::integer, 0)
    )
    on conflict (id) do nothing;
  end loop;

  return v_order;
end;
$$;

revoke all on function public.sync_order(jsonb, jsonb) from public;
grant execute on function public.sync_order(jsonb, jsonb) to authenticated;
grant execute on function public.sync_order(jsonb, jsonb) to service_role;
