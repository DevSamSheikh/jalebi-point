-- Remember the owner's UI language on the single settings row.

alter table public.settings
  add column language text not null default 'en',
  add constraint settings_language_check check (language in ('en', 'ur'));
