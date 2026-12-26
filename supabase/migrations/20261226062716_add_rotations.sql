-- Rotations for Quiet Groups

create or replace function public.qg_local_today()
returns date language sql stable set search_path to ''
as $$ select (now() at time zone 'Asia/Jerusalem')::date $$;

-- 1. Tables

create table public.rotations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (char_length(description) <= 500),
  cadence text not null default 'weekly' check (cadence in ('daily', 'weekly')),
  weekdays smallint[] not null default '{7,1,2,3,4}'
    check (cardinality(weekdays) > 0 and weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  start_date date not null default public.qg_local_today(),
  handoff_time time default '09:00',
  allow_swaps boolean not null default true,
  swap_needs_admin boolean not null default false,
  is_active boolean not null default true,
  owner_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);

create table public.rotation_members (
  rotation_id uuid not null,
  group_id uuid not null,
  user_id uuid not null,
  position int not null check (position > 0),
  is_active boolean not null default true,
  primary key (rotation_id, user_id),
  constraint rotation_members_position_key unique (rotation_id, position)
    deferrable initially deferred,
  foreign key (rotation_id, group_id)
    references public.rotations(id, group_id) on delete cascade,
  foreign key (group_id, user_id)
    references public.group_members(group_id, user_id) on delete cascade
);

create table public.rotation_turns (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null,
  group_id uuid not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  assignee_id uuid references auth.users(id) on delete set null,
  scheduled_id uuid references auth.users(id) on delete set null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'done', 'skipped')),
  done_at timestamptz,
  done_by uuid,
  note text check (char_length(note) <= 300),
  unique (rotation_id, starts_on),
  foreign key (rotation_id, group_id)
    references public.rotations(id, group_id) on delete cascade
);
create index rotation_turns_group_day on public.rotation_turns (group_id, starts_on);
create index rotation_turns_assignee_day on public.rotation_turns (assignee_id, starts_on);

create table public.rotation_swaps (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null,
  group_id uuid not null,
  turn_id uuid not null references public.rotation_turns(id) on delete cascade,
  offered_turn_id uuid references public.rotation_turns(id) on delete cascade,
  requested_by uuid not null default auth.uid(),
  target_id uuid not null,
  status text not null default 'pending' check (status in
    ('pending', 'awaiting_admin', 'accepted', 'declined', 'cancelled', 'expired')),
  message text check (char_length(message) <= 200),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  foreign key (rotation_id, group_id)
    references public.rotations(id, group_id) on delete cascade
);
create unique index rotation_swaps_one_open on public.rotation_swaps (turn_id)
  where status in ('pending', 'awaiting_admin');

-- Indexes covering foreign keys
create index rotations_group on public.rotations (group_id);
create index rotation_members_rotation_group on public.rotation_members (rotation_id, group_id);
create index rotation_members_group_user on public.rotation_members (group_id, user_id);
create index rotation_turns_rotation_group on public.rotation_turns (rotation_id, group_id);
create index rotation_turns_scheduled on public.rotation_turns (scheduled_id);
create index rotation_swaps_rotation_group on public.rotation_swaps (rotation_id, group_id);
create index rotation_swaps_turn on public.rotation_swaps (turn_id);
create index rotation_swaps_offered_turn on public.rotation_swaps (offered_turn_id);

-- 2. RLS and grants: members read, RPCs write

alter table public.rotations enable row level security;
alter table public.rotation_members enable row level security;
alter table public.rotation_turns enable row level security;
alter table public.rotation_swaps enable row level security;

create policy "members read rotations" on public.rotations
  for select to authenticated using (public.qg_is_member(group_id::text));
create policy "members read rotation members" on public.rotation_members
  for select to authenticated using (public.qg_is_member(group_id::text));
create policy "members read rotation turns" on public.rotation_turns
  for select to authenticated using (public.qg_is_member(group_id::text));
create policy "members read rotation swaps" on public.rotation_swaps
  for select to authenticated using (public.qg_is_member(group_id::text));

revoke insert, update, delete, truncate on
  public.rotations, public.rotation_members, public.rotation_turns, public.rotation_swaps
  from anon, authenticated;

-- 3. Filling the schedule (private)

create or replace function public.qg_fill_rotation(p_rotation uuid)
returns void language plpgsql security definer set search_path to ''
as $$
declare
  r public.rotations;
  today date := public.qg_local_today();
  horizon int;
  v_last public.rotation_turns;
  next_day date;
  last_pos int;
  next_user uuid;
  i int := 0;
begin
  select * into r from public.rotations where id = p_rotation for update;
  if r.id is null or not r.is_active then return; end if;
  horizon := case r.cadence when 'weekly' then 6 else 10 end;

  while i < 60 and (select count(*) from public.rotation_turns
                    where rotation_id = r.id and starts_on >= today) < horizon loop
    i := i + 1;
    select * into v_last from public.rotation_turns
      where rotation_id = r.id order by starts_on desc limit 1;

    if r.cadence = 'weekly' then
      next_day := case when v_last.id is null
        then r.start_date + 7 * greatest(0, ceil((today - r.start_date) / 7.0))::int
        else v_last.starts_on + 7 end;
    else
      next_day := case when v_last.id is null
        then greatest(r.start_date, today) else v_last.starts_on + 1 end;
      while not (extract(isodow from next_day)::smallint = any (r.weekdays)) loop
        next_day := next_day + 1;
      end loop;
    end if;

    select position into last_pos from public.rotation_members
      where rotation_id = r.id and user_id = v_last.scheduled_id;
    select user_id into next_user from public.rotation_members
      where rotation_id = r.id and is_active
      order by (position <= coalesce(last_pos, 0)), position
      limit 1;
    exit when next_user is null;

    insert into public.rotation_turns
      (rotation_id, group_id, starts_on, ends_on, assignee_id, scheduled_id)
    values (r.id, r.group_id, next_day,
      case r.cadence when 'weekly' then next_day + 6 else next_day end,
      next_user, next_user);
  end loop;
end;
$$;

create or replace function public.qg_reset_rotation(p_rotation uuid)
returns void language plpgsql security definer set search_path to ''
as $$
begin
  delete from public.rotation_turns
   where rotation_id = p_rotation and status = 'scheduled'
     and starts_on > public.qg_local_today();
  perform public.qg_fill_rotation(p_rotation);
end;
$$;

create or replace function public.qg_fill_rotations()
returns void language plpgsql security definer set search_path to ''
as $$
declare r record;
begin
  update public.rotation_swaps s set status = 'expired', decided_at = now()
    from public.rotation_turns t
   where t.id = s.turn_id and s.status in ('pending', 'awaiting_admin')
     and t.starts_on <= public.qg_local_today();
  for r in select id from public.rotations where is_active loop
    perform public.qg_fill_rotation(r.id);
  end loop;
end;
$$;

create or replace function public.qg_rotation_member_left()
returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  perform public.qg_reset_rotation(old.rotation_id);
  return null;
end;
$$;
create trigger qg_rotation_member_left after delete on public.rotation_members
  for each row execute function public.qg_rotation_member_left();

-- 4. RPCs

create or replace function public.create_rotation(
  p_group uuid, p_title text, p_cadence text, p_weekdays smallint[],
  p_start date, p_members uuid[], p_description text default null)
returns uuid language plpgsql security definer set search_path to ''
as $$
declare v_id uuid;
begin
  if not public.qg_is_admin(p_group::text) then raise exception 'not_manager'; end if;
  if cardinality(p_members) = 0 then raise exception 'no_members'; end if;
  insert into public.rotations (group_id, title, description, cadence, weekdays, start_date)
  values (p_group, btrim(p_title), p_description, p_cadence,
          coalesce(p_weekdays, '{7,1,2,3,4}'), coalesce(p_start, public.qg_local_today()))
  returning id into v_id;
  insert into public.rotation_members (rotation_id, group_id, user_id, position)
  select v_id, p_group, m.uid, m.n::int
  from unnest(p_members) with ordinality as m(uid, n);
  perform public.qg_fill_rotation(v_id);
  return v_id;
end;
$$;

create or replace function public.update_rotation(
  p_rotation uuid, p_title text, p_description text, p_handoff_time time,
  p_allow_swaps boolean, p_swap_needs_admin boolean, p_is_active boolean)
returns void language plpgsql security definer set search_path to ''
as $$
declare v_group uuid;
begin
  select group_id into v_group from public.rotations where id = p_rotation for update;
  if v_group is null or not public.qg_is_admin(v_group::text) then
    raise exception 'not_manager';
  end if;
  update public.rotations set
    title = coalesce(nullif(btrim(p_title), ''), title),
    description = p_description,
    handoff_time = coalesce(p_handoff_time, handoff_time),
    allow_swaps = coalesce(p_allow_swaps, allow_swaps),
    swap_needs_admin = coalesce(p_swap_needs_admin, swap_needs_admin),
    is_active = coalesce(p_is_active, is_active)
  where id = p_rotation;
  perform public.qg_fill_rotation(p_rotation);
end;
$$;

create or replace function public.delete_rotation(p_rotation uuid)
returns void language plpgsql security definer set search_path to ''
as $$
declare v_group uuid;
begin
  select group_id into v_group from public.rotations where id = p_rotation;
  if v_group is null or not public.qg_is_admin(v_group::text) then
    raise exception 'not_manager';
  end if;
  delete from public.rotations where id = p_rotation;
end;
$$;

create or replace function public.set_rotation_members(
  p_rotation uuid, p_members uuid[], p_away uuid[] default '{}')
returns void language plpgsql security definer set search_path to ''
as $$
declare v_group uuid;
begin
  select group_id into v_group from public.rotations where id = p_rotation for update;
  if v_group is null or not public.qg_is_admin(v_group::text) then
    raise exception 'not_manager';
  end if;
  delete from public.rotation_members
   where rotation_id = p_rotation and not (user_id = any (p_members));
  insert into public.rotation_members (rotation_id, group_id, user_id, position, is_active)
  select p_rotation, v_group, m.uid, m.n::int, not (m.uid = any (coalesce(p_away, '{}')))
  from unnest(p_members) with ordinality as m(uid, n)
  on conflict (rotation_id, user_id)
    do update set position = excluded.position, is_active = excluded.is_active;
  perform public.qg_reset_rotation(p_rotation);
end;
$$;

create or replace function public.set_rotation_away(
  p_rotation uuid, p_user uuid, p_away boolean)
returns void language plpgsql security definer set search_path to ''
as $$
declare v_group uuid;
begin
  select group_id into v_group from public.rotations where id = p_rotation;
  if v_group is null or not (public.qg_is_admin(v_group::text)
     or (p_user = auth.uid() and public.qg_is_member(v_group::text))) then
    raise exception 'not_allowed';
  end if;
  update public.rotation_members set is_active = not p_away
   where rotation_id = p_rotation and user_id = p_user;
  perform public.qg_reset_rotation(p_rotation);
end;
$$;

create or replace function public.complete_rotation_turn(p_turn uuid, p_note text default null)
returns void language plpgsql security definer set search_path to ''
as $$
declare t public.rotation_turns;
begin
  select * into t from public.rotation_turns where id = p_turn for update;
  if t.id is null or not (t.assignee_id = auth.uid()
     or public.qg_is_admin(t.group_id::text)) then
    raise exception 'not_allowed';
  end if;
  update public.rotation_turns
     set status = 'done', done_at = now(), done_by = auth.uid(),
         note = coalesce(p_note, note)
   where id = p_turn;
end;
$$;

create or replace function public.qg_trade_turns(p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path to ''
as $$
declare a public.rotation_turns; b public.rotation_turns;
begin
  select * into a from public.rotation_turns where id = p_a for update;
  select * into b from public.rotation_turns where id = p_b for update;
  if a.rotation_id <> b.rotation_id or a.status <> 'scheduled' or b.status <> 'scheduled'
     or least(a.starts_on, b.starts_on) < public.qg_local_today() then
    raise exception 'turn_changed';
  end if;
  update public.rotation_turns set assignee_id = b.assignee_id where id = a.id;
  update public.rotation_turns set assignee_id = a.assignee_id where id = b.id;
  update public.rotation_swaps set status = 'cancelled', decided_at = now()
   where status in ('pending', 'awaiting_admin')
     and (turn_id in (a.id, b.id) or offered_turn_id in (a.id, b.id));
end;
$$;

create or replace function public.pass_rotation_turn(p_turn uuid)
returns uuid language plpgsql security definer set search_path to ''
as $$
declare t public.rotation_turns; n public.rotation_turns;
begin
  select * into t from public.rotation_turns where id = p_turn;
  if t.id is null or not (t.assignee_id = auth.uid()
     or public.qg_is_admin(t.group_id::text)) then
    raise exception 'not_allowed';
  end if;
  select * into n from public.rotation_turns
   where rotation_id = t.rotation_id and starts_on > t.starts_on
     and status = 'scheduled' and assignee_id is distinct from t.assignee_id
   order by starts_on limit 1;
  if n.id is null then raise exception 'no_next_turn'; end if;
  perform public.qg_trade_turns(t.id, n.id);
  return n.assignee_id;
end;
$$;

create or replace function public.request_rotation_swap(
  p_turn uuid, p_offered_turn uuid, p_message text default null)
returns uuid language plpgsql security definer set search_path to ''
as $$
declare t public.rotation_turns; o public.rotation_turns; r public.rotations; v_id uuid;
begin
  select * into t from public.rotation_turns where id = p_turn;
  select * into o from public.rotation_turns where id = p_offered_turn;
  select * into r from public.rotations where id = t.rotation_id;
  if t.id is null or t.assignee_id is distinct from auth.uid() then
    raise exception 'not_your_turn';
  end if;
  if o.id is null or o.rotation_id <> t.rotation_id or o.assignee_id is null
     or o.assignee_id = t.assignee_id then
    raise exception 'bad_offer';
  end if;
  if not r.allow_swaps then raise exception 'swaps_off'; end if;
  if t.status <> 'scheduled' or o.status <> 'scheduled'
     or least(t.starts_on, o.starts_on) <= public.qg_local_today() then
    raise exception 'too_late';
  end if;
  insert into public.rotation_swaps
    (rotation_id, group_id, turn_id, offered_turn_id, requested_by, target_id, message)
  values (t.rotation_id, t.group_id, t.id, o.id, auth.uid(), o.assignee_id,
          left(p_message, 200))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.respond_rotation_swap(p_swap uuid, p_accept boolean)
returns text language plpgsql security definer set search_path to ''
as $$
declare s public.rotation_swaps; r public.rotations;
begin
  select * into s from public.rotation_swaps where id = p_swap for update;
  if s.id is null or s.target_id <> auth.uid() or s.status <> 'pending' then
    raise exception 'not_allowed';
  end if;
  select * into r from public.rotations where id = s.rotation_id;
  if not p_accept then
    update public.rotation_swaps set status = 'declined', decided_at = now(),
      decided_by = auth.uid() where id = s.id;
    return 'declined';
  end if;
  if r.swap_needs_admin then
    update public.rotation_swaps set status = 'awaiting_admin' where id = s.id;
    return 'awaiting_admin';
  end if;
  update public.rotation_swaps set status = 'accepted', decided_at = now(),
    decided_by = auth.uid() where id = s.id;
  perform public.qg_trade_turns(s.turn_id, s.offered_turn_id);
  return 'accepted';
end;
$$;

create or replace function public.decide_rotation_swap(p_swap uuid, p_approve boolean)
returns text language plpgsql security definer set search_path to ''
as $$
declare s public.rotation_swaps;
begin
  select * into s from public.rotation_swaps where id = p_swap for update;
  if s.id is null or s.status <> 'awaiting_admin'
     or not public.qg_is_admin(s.group_id::text) then
    raise exception 'not_allowed';
  end if;
  update public.rotation_swaps
     set status = case when p_approve then 'accepted' else 'declined' end,
         decided_at = now(), decided_by = auth.uid()
   where id = s.id;
  if p_approve then perform public.qg_trade_turns(s.turn_id, s.offered_turn_id); end if;
  return case when p_approve then 'accepted' else 'declined' end;
end;
$$;

create or replace function public.cancel_rotation_swap(p_swap uuid)
returns void language plpgsql security definer set search_path to ''
as $$
declare s public.rotation_swaps;
begin
  select * into s from public.rotation_swaps where id = p_swap for update;
  if s.id is null or s.status not in ('pending', 'awaiting_admin')
     or not (s.requested_by = auth.uid() or public.qg_is_admin(s.group_id::text)) then
    raise exception 'not_allowed';
  end if;
  update public.rotation_swaps set status = 'cancelled', decided_at = now(),
    decided_by = auth.uid() where id = s.id;
end;
$$;

-- 5. Function grants

revoke execute on function
  public.qg_fill_rotation(uuid), public.qg_reset_rotation(uuid),
  public.qg_fill_rotations(), public.qg_trade_turns(uuid, uuid),
  public.qg_rotation_member_left(),
  public.create_rotation(uuid, text, text, smallint[], date, uuid[], text),
  public.update_rotation(uuid, text, text, time, boolean, boolean, boolean),
  public.delete_rotation(uuid),
  public.set_rotation_members(uuid, uuid[], uuid[]),
  public.set_rotation_away(uuid, uuid, boolean),
  public.complete_rotation_turn(uuid, text),
  public.pass_rotation_turn(uuid),
  public.request_rotation_swap(uuid, uuid, text),
  public.respond_rotation_swap(uuid, boolean),
  public.decide_rotation_swap(uuid, boolean),
  public.cancel_rotation_swap(uuid)
  from public, anon;

grant execute on function
  public.create_rotation(uuid, text, text, smallint[], date, uuid[], text),
  public.update_rotation(uuid, text, text, time, boolean, boolean, boolean),
  public.delete_rotation(uuid),
  public.set_rotation_members(uuid, uuid[], uuid[]),
  public.set_rotation_away(uuid, uuid, boolean),
  public.complete_rotation_turn(uuid, text),
  public.pass_rotation_turn(uuid),
  public.request_rotation_swap(uuid, uuid, text),
  public.respond_rotation_swap(uuid, boolean),
  public.decide_rotation_swap(uuid, boolean),
  public.cancel_rotation_swap(uuid)
  to authenticated;

revoke execute on function
  public.qg_fill_rotation(uuid), public.qg_reset_rotation(uuid),
  public.qg_fill_rotations(), public.qg_trade_turns(uuid, uuid),
  public.qg_rotation_member_left()
  from authenticated;

-- 6. Board view

create view public.rotation_board with (security_invoker = true) as
select t.*, r.title, r.cadence, r.handoff_time,
  coalesce(nullif(btrim(p.display_name), ''), '-') as assignee_name,
  (t.starts_on <= public.qg_local_today() and t.ends_on >= public.qg_local_today())
    as is_current
from public.rotation_turns t
join public.rotations r on r.id = t.rotation_id
left join public.profiles p on p.id = t.assignee_id;

grant select on public.rotation_board to authenticated;

-- 7. Nightly job

select cron.schedule('qg-rotations', '5 22 * * *', 'select public.qg_fill_rotations()');
