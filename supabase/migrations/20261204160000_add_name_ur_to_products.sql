-- Optional Urdu display name for products, shown when the UI language is Urdu.

alter table public.products
  add column name_ur text,
  add constraint products_name_ur_length check (
    name_ur is null or char_length(name_ur) <= 100
  );
