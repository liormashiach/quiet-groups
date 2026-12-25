-- קבוצות שקטות: automatic reminders the evening before.
-- This file finds what is due and for whom. Nothing is sent until
-- 20261225140000_reminders_schedule.sql turns the timer on.
begin;

-- The day a reminder was sent. One per person, group and day, so a repeated
-- run can't send it twice. Empty for all other notifications.
alter table public.notifications add column if not exists reminder_on date;
create unique index if not exists notifications_one_reminder_a_day
  on public.notifications (recipient_user_id, group_id, reminder_on);

drop policy if exists "send notifications" on public.notifications;
create policy "send notifications" on public.notifications
  for insert to authenticated
  with check (actor_user_id = auth.uid() and reminder_on is null);

-- Everything due between two dates, one entry per person and item:
--   events       people who are coming, or who promised to bring something.
--                In a family group: everyone who didn't decline.
--   tasks        the person the task is for, while it is open
--   collections  members of units that haven't paid or reported a payment
-- Tabs that are off, or that this person can't see, are skipped.
create or replace function public.qg_due_reminders(p_from date, p_to date)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with member as (
    select gm.group_id, gm.user_id, gm.role, g.type,
      coalesce(nullif(btrim(p.display_name), ''), '-') as name,
      p.language,
      btrim(coalesce(gm.unit_key, '')) as unit_key,
      btrim(coalesce(p.role_badge, '')) as badge,
      g.enabled_tabs, g.admin_only_tabs
    from public.group_members gm
    join public.groups g on g.id = gm.group_id
    left join public.profiles p on p.id = gm.user_id
  ),
  -- Same rule as the payments tab: the managed list, or if there is none,
  -- what each member (not manager) wrote about themselves
  unit as (
    select um.group_id, um.user_id, u.name
    from public.unit_members um
    join public.units u on u.id = um.unit_id
    union
    select m.group_id, m.user_id,
      coalesce(
        nullif(m.unit_key, ''),
        nullif(nullif(m.badge, 'חבר קבוצה'), ''),
        m.name
      )
    from member m
    where m.role is distinct from 'admin'
      and not exists (
        select 1 from public.units u
        where u.group_id = m.group_id and m.type in ('kindergarten', 'building')
      )
  ),
  due as (
    select e.group_id, m.user_id, 'events' as tab, e.title, e.event_date as day,
      nullif(btrim(e.event_time), '') as at,
      null::numeric as amount, null::text as unit, bring.items as bring
    from public.events e
    join member m on m.group_id = e.group_id
    left join public.event_rsvps r on r.event_id = e.id and r.user_id = m.user_id
    left join lateral (
      select string_agg(c ->> 'item', ', ') as items
      from jsonb_array_elements(
        case when jsonb_typeof(e.checklist) = 'array' then e.checklist else '[]' end
      ) c
      where c ->> 'assignedToId' = m.user_id::text
    ) bring on true
    where e.event_date between p_from and p_to
      and (
        r.status = 'going'
        or bring.items is not null
        or (m.type = 'family' and r.status is distinct from 'declined')
      )
    union all
    select t.group_id, t.assigned_user_id, 'tasks', t.title, t.due_date,
      null, null, null, null
    from public.tasks t
    where t.due_date between p_from and p_to
      and t.status is distinct from 'completed'
    union all
    select c.group_id, u.user_id, 'collections', c.title, c.due_date,
      null, c.amount, u.name, null
    from public.collections c
    join unit u on u.group_id = c.group_id
    where c.due_date between p_from and p_to
      and coalesce(c.payment_proofs -> u.name ->> 'status', '') <> 'pending_approval'
      and not exists (
        select 1
        from jsonb_array_elements_text(
          case when jsonb_typeof(c.paid_users) = 'array' then c.paid_users else '[]' end
        ) paid
        where paid = u.name
          or starts_with(paid, u.name || '|')
          or (strpos(paid, '|') = 0 and strpos(paid, '(' || u.name || ')') > 0)
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'group_id', due.group_id, 'user_id', due.user_id, 'name', m.name,
        'language', m.language, 'tab', due.tab, 'title', due.title,
        'day', due.day, 'at', due.at, 'amount', due.amount,
        'unit', due.unit, 'bring', due.bring
      )
      order by due.day, due.at nulls last, due.tab, due.title, due.unit
    ),
    '[]'
  )
  from due
  join member m on m.group_id = due.group_id and m.user_id = due.user_id
  where (
      case when jsonb_typeof(m.enabled_tabs) = 'array'
        and jsonb_array_length(m.enabled_tabs) > 0
      then m.enabled_tabs ? due.tab else true end
    )
    and (m.role = 'admin' or not coalesce(m.admin_only_tabs ? due.tab, false));
$$;

revoke all on function public.qg_due_reminders(date, date) from public, anon, authenticated;
grant execute on function public.qg_due_reminders(date, date) to service_role;

-- The timer proves who it is to the send-push function with a random key that
-- is created here and never leaves the project.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'qg_reminders_key') then
    perform vault.create_secret(
      gen_random_uuid()::text || gen_random_uuid()::text, 'qg_reminders_key'
    );
  end if;
end;
$$;

create or replace function public.qg_check_reminders_key(p_key text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'qg_reminders_key' and decrypted_secret = p_key
  );
$$;

revoke all on function public.qg_check_reminders_key(text) from public, anon, authenticated;
grant execute on function public.qg_check_reminders_key(text) to service_role;

commit;
