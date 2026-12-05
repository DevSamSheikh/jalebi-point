-- Business day cutoff: the shop day ends at this Asia/Karachi time (default
-- 04:00). order_date, the token counter, and every "today" view use the
-- business date: Karachi wall-clock time minus this cutoff, as a date.
alter table public.settings
  add column day_cutoff_time text not null default '04:00';

alter table public.settings
  add constraint settings_day_cutoff_time_check
  check (day_cutoff_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
