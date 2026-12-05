-- Jalebi Point offline writes for orders status, expenses, and closings.
--
-- Orders status changes, expenses, and daily closings now save on the device
-- first and sync later, so expenses.id and daily_closings.id become
-- client-generated UUIDs like orders.id. orders.status_changed_at records
-- when a status change happened locally so sync_order_status() can keep the
-- newest change and never move a served order backwards.

-- ---------------------------------------------------------------------------
-- expenses.id: bigint identity -> uuid
-- ---------------------------------------------------------------------------

alter table public.expenses add column id_new uuid;
update public.expenses set id_new = gen_random_uuid();

alter table public.expenses drop constraint expenses_pkey;
alter table public.expenses drop column id;
alter table public.expenses rename column id_new to id;
alter table public.expenses alter column id set not null;
alter table public.expenses alter column id set default gen_random_uuid();
alter table public.expenses add primary key (id);

-- ---------------------------------------------------------------------------
-- daily_closings.id: bigint identity -> uuid
-- ---------------------------------------------------------------------------

alter table public.daily_closings add column id_new uuid;
update public.daily_closings set id_new = gen_random_uuid();

alter table public.daily_closings drop constraint daily_closings_pkey;
alter table public.daily_closings drop column id;
alter table public.daily_closings rename column id_new to id;
alter table public.daily_closings alter column id set not null;
alter table public.daily_closings alter column id set default gen_random_uuid();
alter table public.daily_closings add primary key (id);

-- ---------------------------------------------------------------------------
-- orders.status_changed_at: timestamp of the latest local status change
-- ---------------------------------------------------------------------------
--
-- Set by the device when it marks an order served or cancelled. The sync
-- function only applies a change when its timestamp is newer than the one
-- already stored, so two tills can never overwrite each other with stale data.

alter table public.orders add column status_changed_at timestamptz;

-- ---------------------------------------------------------------------------
-- sync_order_status: idempotent, conflict-safe status push
-- ---------------------------------------------------------------------------
--
-- Applies a locally queued status change. Rules:
--   * p_status must be 'served' or 'cancelled' (orders never go back to
--     'pending' through sync).
--   * The change is ignored when p_changed_at is not newer than the stored
--     status_changed_at (last writer wins by timestamp).
--   * A 'served' order is terminal: it can never become cancelled or pending
--     again, no matter how new the incoming timestamp is.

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

  -- A served order can never be un-served or cancelled.
  if v_order.status = 'served' and p_status <> 'served' then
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

-- ---------------------------------------------------------------------------
-- Realtime: let other tills see synced orders, expenses, and closings
-- ---------------------------------------------------------------------------

do $$
declare
  v_table text;
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    return;
  end if;

  foreach v_table in array array[
    'orders',
    'order_items',
    'expenses',
    'daily_closings'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        v_table
      );
    end if;
  end loop;
end $$;

-- Delete events need the old row data so Realtime can apply the RLS policy.
alter table public.expenses replica identity full;
alter table public.daily_closings replica identity full;
