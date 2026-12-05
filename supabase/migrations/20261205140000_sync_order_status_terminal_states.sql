-- Fix: a cancelled order must never become served through sync_order_status.
--
-- The previous version only protected 'served' orders. A cancelled order
-- could still be flipped to 'served' by a queued status change with a newer
-- timestamp (for example a second till that had not seen the cancellation).
-- Cancelled is terminal, just like served.

create or replace function public.sync_order_status(
  p_order_id uuid,
  p_status text,
  p_served_at timestamptz,
  p_changed_at timestamptz
)
returns public.orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order
  from public.orders
  where id = p_order_id;

  if v_order.id is null then
    raise exception 'Order % was not found on the server.', p_order_id
      using errcode = '22023';
  end if;

  if p_status is null or p_status not in ('served', 'cancelled') then
    raise exception 'status must be served or cancelled.'
      using errcode = '22023';
  end if;

  if p_changed_at is null then
    raise exception 'changed_at is required.'
      using errcode = '22023';
  end if;

  -- Terminal states never change: a served order stays served and a
  -- cancelled order stays cancelled, no matter the incoming timestamp.
  if v_order.status in ('served', 'cancelled') and v_order.status <> p_status then
    return v_order;
  end if;

  -- Keep whichever change has the newer timestamp.
  if v_order.status_changed_at is not null
    and p_changed_at <= v_order.status_changed_at
  then
    return v_order;
  end if;

  update public.orders
  set
    status = p_status,
    served_at = p_served_at,
    status_changed_at = p_changed_at
  where id = p_order_id
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.sync_order_status(uuid, text, timestamptz, timestamptz) from public;
grant execute on function public.sync_order_status(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.sync_order_status(uuid, text, timestamptz, timestamptz) to service_role;
