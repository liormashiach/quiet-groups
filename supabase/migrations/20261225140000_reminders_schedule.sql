-- קבוצות שקטות: turns the automatic reminders on.
--   Sunday to Thursday at 18:00: what is due tomorrow
--   Friday at 12:00: what is due on Saturday and Sunday
--   Saturday: nothing
-- To turn them off: select cron.unschedule('qg-reminders');
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- p_now is only for testing
create or replace function public.qg_start_reminders(p_now timestamptz default now())
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  local_now timestamp := p_now at time zone 'Asia/Jerusalem';
  today date := local_now::date;
  weekday int := extract(isodow from local_now); -- 1 Monday ... 7 Sunday
  hour int := extract(hour from local_now);
  last_day date;
begin
  if weekday = 5 and hour = 12 then
    last_day := today + 2;
  elsif weekday not in (5, 6) and hour = 18 then
    last_day := today + 1;
  else
    return null;
  end if;

  if public.qg_due_reminders(today + 1, last_day) = '[]'::jsonb then
    return null;
  end if;

  return net.http_post(
    url := 'https://rftnbpmudtrpqpiwcyfc.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminders-key', (
        select decrypted_secret from vault.decrypted_secrets
        where name = 'qg_reminders_key'
      )
    ),
    body := jsonb_build_object('today', today, 'from', today + 1, 'to', last_day),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function public.qg_start_reminders(timestamptz)
  from public, anon, authenticated;

-- The timer runs in UTC, so it wakes at both possible hours (summer and winter
-- time) and the function above checks the clock in Israel. The second run, ten
-- minutes later, only sends what the first one didn't manage to.
select cron.schedule(
  'qg-reminders', '0,10 9,10,15,16 * * *', 'select public.qg_start_reminders()'
);
