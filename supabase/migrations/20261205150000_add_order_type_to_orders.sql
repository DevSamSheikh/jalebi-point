-- Add order_type column to orders table for dine-in/takeaway distinction

alter table public.orders
  add column order_type text not null default 'takeaway';

alter table public.orders
  add constraint orders_order_type_check check (order_type in ('dine-in', 'takeaway'));
