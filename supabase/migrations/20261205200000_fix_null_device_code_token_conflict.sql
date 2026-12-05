-- Fix NULL device_code handling in token conflict detection
-- PostgreSQL unique indexes treat NULL values as distinct by default,
-- so orders with NULL device_code and same token number were not caught.
-- This migration:
-- 1. Flags existing duplicates (keep oldest as false, set others to true)
-- 2. Recreates the partial unique index to treat NULL device codes as equal

-- Step 1: Flag existing duplicates
-- For each group of rows with same (order_date, device_code treated as equal when both NULL, token_number)
-- where more than one has token_conflict = false, keep the oldest as false and set others to true

with duplicates as (
  select
    id,
    order_date,
    device_code,
    token_number,
    created_at,
    row_number() over (
      partition by order_date, coalesce(device_code, ''), token_number
      order by created_at asc
    ) as rn
  from public.orders
  where token_conflict = false
)
update public.orders o
set token_conflict = true
from duplicates d
where o.id = d.id
  and d.rn > 1;

-- Step 2: Recreate the partial unique index to treat NULL device codes as equal
-- Drop the existing index
drop index if exists public.orders_order_date_device_token_unique_idx;

-- Create new index using coalesce to treat NULL device_code as empty string
create unique index orders_order_date_device_token_unique_idx
  on public.orders (order_date, coalesce(device_code, ''), token_number)
  where token_conflict = false;

-- Note: sync_order already uses IS NOT DISTINCT FROM for device_code comparison
-- (see migration 20261205190000_sync_order_concurrent_safe.sql line 111)
-- This correctly treats two NULL device codes as equal.
