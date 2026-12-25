-- קבוצות שקטות: remember each person's language, so that notifications sent to
-- them are written in it. Empty until they next open the app, and treated as
-- Hebrew until then. Existing policies already let people edit only their own
-- profile and read the profiles of people in their groups.
alter table public.profiles
  add column if not exists language text
  check (language in ('he', 'en', 'ru', 'ar'));
