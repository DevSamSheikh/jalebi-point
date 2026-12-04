-- Pricing is whole rupees: line totals and the order total are rounded to the
-- nearest rupee so the shop never sees paise (Rs 1000, never Rs 1000.60).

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
      0
    )
  from jsonb_array_elements(p_items) as item;

  return v_order;
end;
$$;
