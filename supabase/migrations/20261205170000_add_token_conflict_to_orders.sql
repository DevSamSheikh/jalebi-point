-- Add token_conflict flag to orders table for handling duplicate token clashes

alter table public.orders
  add column token_conflict boolean not null default false;
