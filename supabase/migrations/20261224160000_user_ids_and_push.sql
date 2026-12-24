-- קבוצות שקטות: identify people by user id + push notifications
--
-- Run once in Supabase > SQL Editor (safe to run again).
-- It only ADDS columns and tables. The old name columns, polls.options votes
-- and events.rsvps are left as they are, so they also serve as a backup.

begin;

-- ---------------------------------------------------------------- helpers --

create or replace function public.qg_is_member(p_group text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.user_id = auth.uid()
      and gm.group_id::text = p_group
  );
$$;
revoke all on function public.qg_is_member(text) from public, anon;
grant execute on function public.qg_is_member(text) to authenticated, service_role;

-- Finds the one member a stored label ("Name" / "Name (unit • relation)")
-- belongs to. Returns null when nobody, or more than one person, matches.
create or replace function public.qg_find_member(p_group text, p_label text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_label text := lower(btrim(coalesce(p_label, '')));
  v_ids uuid[];
begin
  if v_label = '' then
    return null;
  end if;

  -- 1. The full, current label
  select array_agg(m.user_id) into v_ids
  from (
    select gm.user_id,
           pr.display_name,
           concat_ws(' • ',
             nullif(gm.unit_key, ''),
             nullif(coalesce(nullif(gm.member_relation, ''), pr.role_badge), '')
           ) as details
    from public.group_members gm
    join public.profiles pr on pr.id = gm.user_id
    where gm.group_id::text = p_group
  ) m
  where m.details <> ''
    and lower(m.display_name || ' (' || m.details || ')') = v_label;
  if cardinality(v_ids) = 1 then
    return v_ids[1];
  end if;

  -- 2. The name alone, with or without older details after it
  select array_agg(gm.user_id) into v_ids
  from public.group_members gm
  join public.profiles pr on pr.id = gm.user_id
  where gm.group_id::text = p_group
    and btrim(coalesce(pr.display_name, '')) <> ''
    and (v_label = lower(btrim(pr.display_name))
         or starts_with(v_label, lower(btrim(pr.display_name)) || ' ('));
  if cardinality(v_ids) = 1 then
    return v_ids[1];
  end if;

  return null;
end;
$$;
revoke all on function public.qg_find_member(text, text) from public, anon, authenticated;

-- --------------------------------------------------- who created each item --

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('announcements',   'author'),
      ('exchange_items',  'owner_name'),
      ('events',          'organizer'),
      ('recommendations', 'author'),
      ('polls',           'creator'),
      ('collections',     'creator')
    ) as v(tbl, label_col)
  loop
    execute format(
      'alter table public.%I add column if not exists owner_id uuid
         references auth.users(id) on delete set null', t.tbl);
    execute format(
      'update public.%I set owner_id = public.qg_find_member(group_id::text, %I)
        where owner_id is null and %I is not null',
      t.tbl, t.label_col, t.label_col);
    -- Set after the backfill, so only new rows get it
    execute format(
      'alter table public.%I alter column owner_id set default auth.uid()', t.tbl);
  end loop;
end;
$$;

alter table public.exchange_items
  add column if not exists reserved_by_id uuid references auth.users(id) on delete set null;
update public.exchange_items
   set reserved_by_id = public.qg_find_member(group_id::text, reserved_by)
 where reserved_by_id is null and reserved_by is not null;

alter table public.tasks
  add column if not exists assigned_user_id uuid references auth.users(id) on delete set null;
update public.tasks
   set assigned_user_id = public.qg_find_member(group_id::text, assigned_to)
 where assigned_user_id is null and assigned_to is not null;

-- ------------------------------------------------------------ poll votes --
-- One row per person per poll, so simultaneous votes can't overwrite each
-- other. option_key is null after a vote is withdrawn. Old votes that can't be
-- matched to a member keep their label and have no user_id.

do $$
begin
  if to_regclass('public.poll_votes') is null then
    -- "as select" copies the id types that polls already uses
    create table public.poll_votes as
      select id as poll_id, group_id from public.polls with no data;
    alter table public.poll_votes
      add column id bigint generated always as identity primary key,
      add column user_id uuid default auth.uid() references auth.users(id) on delete set null,
      add column label text not null default '',
      add column option_key text,
      add column updated_at timestamptz not null default now(),
      alter column poll_id set not null,
      alter column group_id set not null,
      add foreign key (poll_id) references public.polls(id) on delete cascade,
      add unique (poll_id, user_id);
    create index on public.poll_votes (group_id);

    with opts as (
      select p.id as poll_id, p.group_id, o.opt, o.n,
             case when jsonb_typeof(o.opt) = 'object'
                  then coalesce(o.opt ->> 'id', (o.n - 1)::text)
                  else (o.n - 1)::text end as option_key,
             to_jsonb(p) -> 'votes' as votes_map,
             bool_or(jsonb_typeof(o.opt) = 'object' and o.opt ? 'votes')
               over (partition by p.id) as nested
      from public.polls p
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(to_jsonb(p) -> 'options') = 'array'
             then to_jsonb(p) -> 'options' else '[]'::jsonb end
      ) with ordinality as o(opt, n)
    ),
    voters as (
      select poll_id, group_id, option_key, n,
             case when nested then opt -> 'votes'
                  else coalesce(votes_map -> option_key, votes_map -> (n - 1)::text)
             end as list
      from opts
    )
    insert into public.poll_votes (poll_id, group_id, option_key, label, user_id)
    select v.poll_id, v.group_id, v.option_key, l.label,
           public.qg_find_member(v.group_id::text, l.label)
    from voters v
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(v.list) = 'array' then v.list else '[]'::jsonb end
    ) as l(label)
    order by v.poll_id, v.n
    on conflict do nothing;
  end if;
end;
$$;

-- When a poll is edited, votes for options that no longer exist are withdrawn
create or replace function public.qg_clear_removed_poll_options()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_options jsonb := to_jsonb(new) -> 'options';
begin
  if jsonb_typeof(v_options) = 'array' then
    update public.poll_votes pv
       set option_key = null, updated_at = now()
     where pv.poll_id = new.id
       and pv.option_key is not null
       and pv.option_key not in (
         select case when jsonb_typeof(o.opt) = 'object'
                     then coalesce(o.opt ->> 'id', (o.n - 1)::text)
                     else (o.n - 1)::text end
         from jsonb_array_elements(v_options) with ordinality as o(opt, n)
       );
  end if;
  return new;
end;
$$;
drop trigger if exists qg_clear_removed_poll_options on public.polls;
create trigger qg_clear_removed_poll_options
  after update of options on public.polls
  for each row execute function public.qg_clear_removed_poll_options();

-- ----------------------------------------------------------- event RSVPs --

do $$
begin
  if to_regclass('public.event_rsvps') is null then
    create table public.event_rsvps as
      select id as event_id, group_id from public.events with no data;
    alter table public.event_rsvps
      add column id bigint generated always as identity primary key,
      add column user_id uuid default auth.uid() references auth.users(id) on delete set null,
      add column label text not null default '',
      add column status text not null check (status in ('going', 'maybe', 'declined')),
      add column updated_at timestamptz not null default now(),
      alter column event_id set not null,
      alter column group_id set not null,
      add foreign key (event_id) references public.events(id) on delete cascade,
      add unique (event_id, user_id);
    create index on public.event_rsvps (group_id);

    insert into public.event_rsvps (event_id, group_id, status, label, user_id)
    select e.id, e.group_id, s.status, l.label,
           public.qg_find_member(e.group_id::text, l.label)
    from public.events e
    cross join (values ('going', 1), ('maybe', 2), ('declined', 3)) as s(status, ord)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(to_jsonb(e) -> 'rsvps' -> s.status) = 'array'
           then to_jsonb(e) -> 'rsvps' -> s.status else '[]'::jsonb end
    ) as l(label)
    order by e.id, s.ord
    on conflict do nothing;
  end if;
end;
$$;

-- Members see their group's votes and RSVPs, and can only write their own
alter table public.poll_votes enable row level security;
alter table public.event_rsvps enable row level security;
revoke all on public.poll_votes, public.event_rsvps from anon, authenticated;
grant select, insert, update on public.poll_votes, public.event_rsvps to authenticated;
grant all on public.poll_votes, public.event_rsvps to service_role;

drop policy if exists "members read votes" on public.poll_votes;
create policy "members read votes" on public.poll_votes
  for select to authenticated using (public.qg_is_member(group_id::text));
drop policy if exists "members add own vote" on public.poll_votes;
create policy "members add own vote" on public.poll_votes
  for insert to authenticated with check (
    user_id = auth.uid() and public.qg_is_member(group_id::text)
    and exists (select 1 from public.polls p
                where p.id = poll_votes.poll_id and p.group_id = poll_votes.group_id));
drop policy if exists "members change own vote" on public.poll_votes;
create policy "members change own vote" on public.poll_votes
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid() and public.qg_is_member(group_id::text)
    and exists (select 1 from public.polls p
                where p.id = poll_votes.poll_id and p.group_id = poll_votes.group_id));

drop policy if exists "members read rsvps" on public.event_rsvps;
create policy "members read rsvps" on public.event_rsvps
  for select to authenticated using (public.qg_is_member(group_id::text));
drop policy if exists "members add own rsvp" on public.event_rsvps;
create policy "members add own rsvp" on public.event_rsvps
  for insert to authenticated with check (
    user_id = auth.uid() and public.qg_is_member(group_id::text)
    and exists (select 1 from public.events e
                where e.id = event_rsvps.event_id and e.group_id = event_rsvps.group_id));
drop policy if exists "members change own rsvp" on public.event_rsvps;
create policy "members change own rsvp" on public.event_rsvps
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid() and public.qg_is_member(group_id::text)
    and exists (select 1 from public.events e
                where e.id = event_rsvps.event_id and e.group_id = event_rsvps.group_id));

-- --------------------------------------------------------- notifications --

alter table public.notifications
  add column if not exists recipient_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists actor_user_id uuid references auth.users(id) on delete set null,
  add column if not exists kind text not null default 'action', -- 'action' is pushed, 'info' is not
  add column if not exists tab text,
  add column if not exists pushed_at timestamptz;
update public.notifications
   set recipient_user_id = public.qg_find_member(group_id::text, recipient_user)
 where recipient_user_id is null and recipient_user is not null;
create index if not exists notifications_recipient_idx
  on public.notifications (recipient_user_id, group_id, created_at desc);
create index if not exists notifications_to_push_idx
  on public.notifications (actor_user_id, created_at) where pushed_at is null;

-- A notification can now reach someone's phone, so check who is sending it
create or replace function public.qg_check_notification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if not public.qg_is_member(new.group_id::text) then
      raise exception 'Only group members can send notifications';
    end if;
    if new.recipient_user_id is not null and not exists (
      select 1 from public.group_members gm
      where gm.group_id = new.group_id and gm.user_id = new.recipient_user_id
    ) then
      raise exception 'The recipient is not a member of this group';
    end if;
    new.actor_user_id := auth.uid();
    new.pushed_at := null;
  elsif auth.role() = 'anon' then
    raise exception 'Sign in to send notifications';
  end if;
  return new;
end;
$$;
drop trigger if exists qg_check_notification on public.notifications;
create trigger qg_check_notification
  before insert on public.notifications
  for each row execute function public.qg_check_notification();

-- The old rule compared names, which rejected notifications from anyone whose
-- label has a unit or relation, and let people read others' by renaming.
alter table public.notifications enable row level security;
drop policy if exists "Allow users access to notifications" on public.notifications;
drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications
  for select to authenticated using (recipient_user_id = auth.uid());
drop policy if exists "mark own notifications read" on public.notifications;
create policy "mark own notifications read" on public.notifications
  for update to authenticated
  using (recipient_user_id = auth.uid()) with check (recipient_user_id = auth.uid());
-- qg_check_notification above has already verified both people's membership
drop policy if exists "send notifications" on public.notifications;
create policy "send notifications" on public.notifications
  for insert to authenticated with check (actor_user_id = auth.uid());

-- ---------------------------------------------- devices that receive push --

create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
drop policy if exists "read own devices" on public.push_subscriptions;
create policy "read own devices" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "remove own devices" on public.push_subscriptions;
create policy "remove own devices" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- A function rather than a plain insert: when another person signs in on the
-- same device, the device moves to them.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- ---------------------------------------------------------- live updates --

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['poll_votes', 'event_rsvps', 'notifications'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;

commit;

-- Result: how many old entries could not be matched to one member.
-- They still show by name; they just aren't linked to an account.
select 'votes' as what, count(*) filter (where user_id is null) as not_matched, count(*) as total from public.poll_votes
union all select 'rsvps', count(*) filter (where user_id is null), count(*) from public.event_rsvps
union all select 'tasks', count(*) filter (where assigned_user_id is null and assigned_to is not null), count(*) from public.tasks
union all select 'announcements', count(*) filter (where owner_id is null), count(*) from public.announcements
union all select 'exchange_items', count(*) filter (where owner_id is null), count(*) from public.exchange_items
union all select 'events', count(*) filter (where owner_id is null), count(*) from public.events
union all select 'recommendations', count(*) filter (where owner_id is null), count(*) from public.recommendations
union all select 'polls', count(*) filter (where owner_id is null), count(*) from public.polls
union all select 'collections', count(*) filter (where owner_id is null), count(*) from public.collections;
