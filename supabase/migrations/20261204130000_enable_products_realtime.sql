-- Enable live product updates for the Products page.
--
-- Run this after the main schema migration. It is safe to run more than once.

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'products'
  ) then
    execute 'alter publication supabase_realtime add table public.products';
  end if;
end;
$$;

-- Delete events need the old row data so Realtime can apply the RLS policy.
alter table public.products replica identity full;
