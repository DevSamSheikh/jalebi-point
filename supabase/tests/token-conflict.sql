-- Token Conflict SQL Tests
-- Run this script in Supabase SQL Editor to verify sync_order handles token conflicts correctly
-- Requires migrations 20261205170000, 20261205180000, 20261205190000, and 20261205200000 to be applied
--
-- How to run:
-- 1. Open Supabase Dashboard → SQL Editor
-- 2. Paste this entire script
-- 3. Click "Run"
-- 4. Check the output for PASS/FAIL for each test
--
-- Note: This script uses a transaction (begin/rollback) so it won't affect your data

-- Test setup: Clean up any existing test data
begin;

-- Clean up test orders from previous runs
delete from public.order_items
where order_id in (
  select id from public.orders
  where device_code = 'TEST_DEVICE'
    and order_date = '2026-12-05'
);

delete from public.orders
where device_code = 'TEST_DEVICE'
  and order_date = '2026-12-05';

-- Test (a): Normal order saves with token_conflict = false
select 'Test (a): Normal order saves with token_conflict = false' as test_name;

with test_order as (
  select public.sync_order(
    '{
      "id": "11111111-1111-1111-1111-111111111111",
      "token_number": 1,
      "order_date": "2026-12-05",
      "device_code": "TEST_DEVICE",
      "total_amount": 100,
      "status": "pending",
      "order_type": "takeaway",
      "created_at": "2026-12-05T10:00:00Z"
    }'::jsonb,
    '[{
      "id": "22222222-2222-2222-2222-222222222222",
      "product_name": "Jalebi",
      "price_type": "kg",
      "unit_price": 200,
      "quantity": 0.5,
      "line_total": 100,
      "position": 0
    }]'::jsonb
  ) as order_result
)
select
  order_result.id,
  order_result.token_number,
  order_result.token_conflict,
  case when order_result.token_conflict = false then 'PASS' else 'FAIL' end as result
from test_order;

-- Test (b): Second order with different UUID and same token saves with token_conflict = true
select 'Test (b): Second order with different UUID and same token saves with token_conflict = true' as test_name;

with test_order as (
  select public.sync_order(
    '{
      "id": "33333333-3333-3333-3333-333333333333",
      "token_number": 1,
      "order_date": "2026-12-05",
      "device_code": "TEST_DEVICE",
      "total_amount": 150,
      "status": "pending",
      "order_type": "takeaway",
      "created_at": "2026-12-05T10:01:00Z"
    }'::jsonb,
    '[{
      "id": "44444444-4444-4444-4444-444444444444",
      "product_name": "Samosa",
      "price_type": "plate",
      "unit_price": 150,
      "quantity": 1,
      "line_total": 150,
      "position": 0
    }]'::jsonb
  ) as order_result
)
select
  order_result.id,
  order_result.token_number,
  order_result.token_conflict,
  case when order_result.token_conflict = true then 'PASS' else 'FAIL' end as result
from test_order;

-- Test (c): Same UUID sent twice creates only one row
select 'Test (c): Same UUID sent twice creates only one row' as test_name;

with first_call as (
  select public.sync_order(
    '{
      "id": "55555555-5555-5555-5555-555555555555",
      "token_number": 2,
      "order_date": "2026-12-05",
      "device_code": "TEST_DEVICE",
      "total_amount": 200,
      "status": "pending",
      "order_type": "dine-in",
      "created_at": "2026-12-05T10:02:00Z"
    }'::jsonb,
    '[{
      "id": "66666666-6666-6666-6666-666666666666",
      "product_name": "Gulab Jamun",
      "price_type": "plate",
      "unit_price": 200,
      "quantity": 1,
      "line_total": 200,
      "position": 0
    }]'::jsonb
  ) as order_result
),
second_call as (
  select public.sync_order(
    '{
      "id": "55555555-5555-5555-5555-555555555555",
      "token_number": 2,
      "order_date": "2026-12-05",
      "device_code": "TEST_DEVICE",
      "total_amount": 200,
      "status": "pending",
      "order_type": "dine-in",
      "created_at": "2026-12-05T10:02:00Z"
    }'::jsonb,
    '[{
      "id": "66666666-6666-6666-6666-666666666666",
      "product_name": "Gulab Jamun",
      "price_type": "plate",
      "unit_price": 200,
      "quantity": 1,
      "line_total": 200,
      "position": 0
    }]'::jsonb
  ) as order_result
)
select
  (select count(*) from public.orders where id = '55555555-5555-5555-5555-555555555555') as row_count,
  case when (select count(*) from public.orders where id = '55555555-5555-5555-5555-555555555555') = 1 then 'PASS' else 'FAIL' end as result;

-- Test (d): Status update for a conflicted order works
select 'Test (d): Status update for a conflicted order works' as test_name;

-- First, get the conflicted order ID from test (b)
with conflicted_order as (
  select id from public.orders
  where device_code = 'TEST_DEVICE'
    and order_date = '2026-12-05'
    and token_number = 1
    and token_conflict = true
  limit 1
),
status_update as (
  select public.sync_order_status(
    (select id from conflicted_order),
    'served',
    '2026-12-05T10:05:00Z'::timestamptz,
    '2026-12-05T10:05:00Z'::timestamptz
  ) as status_result
)
select
  status_result.id,
  status_result.status,
  status_result.served_at,
  case when status_result.status = 'served' then 'PASS' else 'FAIL' end as result
from status_update;

-- Test (e): Status update for a non-existent order raises exception (expected behavior)
select 'Test (e): Status update for a non-existent order raises exception (expected behavior)' as test_name;

do $$
declare
  v_result public.orders;
begin
  begin
    v_result := public.sync_order_status(
      '99999999-9999-9999-9999-999999999999'::uuid,
      'served',
      '2026-12-05T10:06:00Z'::timestamptz,
      '2026-12-05T10:06:00Z'::timestamptz
    );
    -- If we get here, the function didn't raise an exception (unexpected)
    raise notice 'FAIL: sync_order_status did not raise exception for non-existent order';
  exception
    when others then
      -- Expected: function raises exception for non-existent order
      if sqlerrm like '%was not found on the server%' then
        raise notice 'PASS: sync_order_status correctly raised exception for non-existent order';
      else
        raise notice 'FAIL: sync_order_status raised unexpected exception: %', sqlerrm;
      end if;
  end;
end $$;

-- Test (f): NULL device_code - two orders with same token should flag second one
select 'Test (f): NULL device_code - two orders with same token should flag second one' as test_name;

-- Clean up any NULL device_code test orders
delete from public.order_items
where order_id in (
  select id from public.orders
  where device_code is null
    and order_date = '2026-12-05'
);

delete from public.orders
where device_code is null
  and order_date = '2026-12-05';

-- First order with NULL device_code
with first_order as (
  select public.sync_order(
    '{
      "id": "77777777-7777-7777-7777-777777777777",
      "token_number": 3,
      "order_date": "2026-12-05",
      "device_code": null,
      "total_amount": 100,
      "status": "pending",
      "order_type": "takeaway",
      "created_at": "2026-12-05T10:07:00Z"
    }'::jsonb,
    '[{
      "id": "88888888-8888-8888-8888-888888888888",
      "product_name": "Jalebi",
      "price_type": "kg",
      "unit_price": 200,
      "quantity": 0.5,
      "line_total": 100,
      "position": 0
    }]'::jsonb
  ) as order_result
)
select
  order_result.id,
  order_result.token_number,
  order_result.device_code,
  order_result.token_conflict,
  case when order_result.token_conflict = false then 'PASS (first order)' else 'FAIL' end as result
from first_order;

-- Second order with NULL device_code and same token
with second_order as (
  select public.sync_order(
    '{
      "id": "99999999-9999-9999-9999-999999999998",
      "token_number": 3,
      "order_date": "2026-12-05",
      "device_code": null,
      "total_amount": 150,
      "status": "pending",
      "order_type": "takeaway",
      "created_at": "2026-12-05T10:08:00Z"
    }'::jsonb,
    '[{
      "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "product_name": "Samosa",
      "price_type": "plate",
      "unit_price": 150,
      "quantity": 1,
      "line_total": 150,
      "position": 0
    }]'::jsonb
  ) as order_result
)
select
  order_result.id,
  order_result.token_number,
  order_result.device_code,
  order_result.token_conflict,
  case when order_result.token_conflict = true then 'PASS (second order flagged)' else 'FAIL' end as result
from second_order;

-- Verify final state
select 'Final state verification' as test_name;
select
  id,
  token_number,
  order_date,
  device_code,
  token_conflict,
  status,
  total_amount
from public.orders
where (device_code = 'TEST_DEVICE' or device_code is null)
  and order_date = '2026-12-05'
order by created_at;

-- Clean up test data
rollback;
