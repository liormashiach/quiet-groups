-- קבוצות שקטות: a managed list of units (children / apartments).
-- Only managers add, rename, merge or delete units; parents pick from the list.
-- Applies to kindergarten and building groups. Family groups are unchanged.
--
-- group_members.unit_key stays, but is now filled in from the list. Attendance
-- and payments keep storing the unit's name, which is unique inside a group;
-- renaming or merging updates them too, so the history stays connected.

begin;

create or replace function public.qg_clean_unit(p_name text)
returns text language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(translate(coalesce(p_name, ''), '|,', '  '), '\s+', ' ', 'g')) $$;

-- Two names that differ only in case, spaces, quotes or dashes are the same
create or replace function public.qg_unit_match(p_name text)
returns text language sql immutable set search_path = ''
as $$ select lower(regexp_replace(coalesce(p_name, ''), '[\s"''`´’‘“”׳״.־–-]+', '', 'g')) $$;

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60 and public.qg_unit_match(name) <> ''),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);
create unique index if not exists units_group_name_idx
  on public.units (group_id, public.qg_unit_match(name));

-- Who belongs to which unit. A parent can have several children in a group.
create table if not exists public.unit_members (
  unit_id uuid not null,
  user_id uuid not null,
  group_id uuid not null,
  primary key (unit_id, user_id),
  foreign key (unit_id, group_id) references public.units(id, group_id) on delete cascade,
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);
create index if not exists unit_members_member_idx on public.unit_members (group_id, user_id);

-- "My child isn't on the list": waits for a manager. One open request each.
create table if not exists public.unit_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  user_id uuid not null,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);

alter table public.units enable row level security;
alter table public.unit_members enable row level security;
alter table public.unit_requests enable row level security;
revoke all on public.units, public.unit_members, public.unit_requests from anon, authenticated;
-- Read only: every change goes through the functions below
grant select on public.units, public.unit_members, public.unit_requests to authenticated;
grant all on public.units, public.unit_members, public.unit_requests to service_role;

drop policy if exists "members read units" on public.units;
create policy "members read units" on public.units
  for select to authenticated using (public.qg_is_member(group_id::text));
drop policy if exists "members read unit members" on public.unit_members;
create policy "members read unit members" on public.unit_members
  for select to authenticated using (public.qg_is_member(group_id::text));
drop policy if exists "read own or managed requests" on public.unit_requests;
create policy "read own or managed requests" on public.unit_requests
  for select to authenticated
  using (user_id = auth.uid() or public.qg_is_admin(group_id::text));

-- ------------------------------------------- group_members.unit_key mirror --

create or replace function public.qg_sync_unit_key(p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('qg.sync_units', 'on', true);
  update public.group_members gm
     set unit_key = (
       select string_agg(u.name, ', ' order by u.name)
       from public.unit_members um
       join public.units u on u.id = um.unit_id
       where um.group_id = p_group and um.user_id = p_user)
   where gm.group_id = p_group and gm.user_id = p_user;
  perform set_config('qg.sync_units', 'off', true);
end;
$$;

create or replace function public.qg_unit_members_changed()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.qg_sync_unit_key(old.group_id, old.user_id);
  else
    perform public.qg_sync_unit_key(new.group_id, new.user_id);
  end if;
  return null;
end;
$$;

-- Same rules as before, plus: unit_key can't be typed in by hand any more
create or replace function public.qg_protect_membership()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new; -- server-side scripts and the SQL editor
  end if;
  if new.group_id is distinct from old.group_id
     or new.user_id is distinct from old.user_id then
    raise exception 'A membership cannot be moved';
  end if;
  if new.role is distinct from old.role
     and not public.qg_is_admin(old.group_id::text) then
    raise exception 'Only a group manager can change roles';
  end if;
  if new.unit_key is distinct from old.unit_key
     and coalesce(current_setting('qg.sync_units', true), '') <> 'on'
     and exists (select 1 from public.groups g
                 where g.id = old.group_id and g.type in ('kindergarten', 'building')) then
    new.unit_key := old.unit_key;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------ keeping history connected --

create or replace function public.qg_move_unit_history(p_group uuid, p_old text, p_new text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  c record;
  v_paid jsonb;
  v_proofs jsonb;
  v_a jsonb;
  v_b jsonb;
begin
  if p_old = p_new then
    return;
  end if;

  -- Attendance: when both names have a row for the same day, combine them
  update public.daily_attendance t
     set status = case when t.status = 'pending' then s.status else t.status end,
         pickup_by = coalesce(nullif(t.pickup_by, ''), s.pickup_by),
         note = coalesce(nullif(t.note, ''), s.note)
    from public.daily_attendance s
   where t.group_id = p_group and btrim(t.unit_key) = p_new
     and s.group_id = p_group and btrim(s.unit_key) = p_old
     and s.attendance_date = t.attendance_date;
  delete from public.daily_attendance s
   using public.daily_attendance t
   where s.group_id = p_group and btrim(s.unit_key) = p_old
     and t.group_id = p_group and btrim(t.unit_key) = p_new
     and t.attendance_date = s.attendance_date;
  update public.daily_attendance
     set unit_key = p_new
   where group_id = p_group and btrim(unit_key) = p_old;

  -- Payments: paid_users holds "unit|payer", payment_proofs is keyed by unit
  for c in
    select id, paid_users, payment_proofs from public.collections
    where group_id = p_group for update
  loop
    v_paid := c.paid_users;
    if jsonb_typeof(v_paid) = 'array' then
      select coalesce(jsonb_agg(entry order by n), '[]'::jsonb) into v_paid
      from (
        select distinct on (split_part(entry, '|', 1)) entry, n
        from (
          select case
                   when e = p_old then p_new
                   when starts_with(e, p_old || '|') then p_new || substr(e, char_length(p_old) + 1)
                   else e
                 end as entry, n
          from jsonb_array_elements_text(c.paid_users) with ordinality as x(e, n)
        ) renamed
        order by split_part(entry, '|', 1), n
      ) one_per_unit;
    end if;

    v_proofs := c.payment_proofs;
    if jsonb_typeof(v_proofs) = 'object' and v_proofs ? p_old then
      v_a := v_proofs -> p_old;
      v_b := v_proofs -> p_new;
      v_proofs := (v_proofs - p_old) || jsonb_build_object(p_new,
        case
          when v_b is null then v_a
          when v_b ->> 'status' = 'approved' then v_b
          when v_a ->> 'status' = 'approved' then v_a
          when coalesce(v_a ->> 'updated_at', '') > coalesce(v_b ->> 'updated_at', '') then v_a
          else v_b
        end);
    end if;

    if v_paid is distinct from c.paid_users or v_proofs is distinct from c.payment_proofs then
      update public.collections
         set paid_users = v_paid, payment_proofs = v_proofs
       where id = c.id;
    end if;
  end loop;
end;
$$;

-- ------------------------------------------------------- functions the app calls --

-- Adds many names at once; names already on the list are skipped.
-- Returns how many were added.
create or replace function public.add_units(p_group uuid, p_names text[])
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.qg_is_admin(p_group::text) then
    raise exception 'not_manager';
  end if;
  if cardinality(p_names) > 500 then
    raise exception 'too_many';
  end if;
  insert into public.units (group_id, name)
  select p_group, left(public.qg_clean_unit(n), 60)
  from unnest(p_names) as n
  where public.qg_unit_match(public.qg_clean_unit(n)) <> ''
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.rename_unit(p_unit uuid, p_name text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v public.units;
  v_name text := left(public.qg_clean_unit(p_name), 60);
  m record;
begin
  select * into v from public.units where id = p_unit for update;
  if v.id is null or not public.qg_is_admin(v.group_id::text) then
    raise exception 'not_manager';
  end if;
  if public.qg_unit_match(v_name) = '' then
    raise exception 'empty_name';
  end if;
  begin
    update public.units set name = v_name where id = p_unit;
  exception when unique_violation then
    raise exception 'duplicate_name';
  end;
  perform public.qg_move_unit_history(v.group_id, v.name, v_name);
  for m in select user_id from public.unit_members where unit_id = p_unit loop
    perform public.qg_sync_unit_key(v.group_id, m.user_id);
  end loop;
end;
$$;

-- p_from disappears; its parents, attendance and payments move to p_into
create or replace function public.merge_units(p_from uuid, p_into uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.units;
  b public.units;
begin
  select * into a from public.units where id = p_from for update;
  select * into b from public.units where id = p_into for update;
  if a.id is null or b.id is null or a.id = b.id or a.group_id <> b.group_id
     or not public.qg_is_admin(a.group_id::text) then
    raise exception 'not_manager';
  end if;
  perform public.qg_move_unit_history(a.group_id, a.name, b.name);
  insert into public.unit_members (unit_id, user_id, group_id)
  select b.id, user_id, group_id from public.unit_members where unit_id = a.id
  on conflict do nothing;
  delete from public.units where id = a.id;
end;
$$;

-- Attendance and payment records are kept
create or replace function public.delete_unit(p_unit uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.units where id = p_unit;
  if v_group is null or not public.qg_is_admin(v_group::text) then
    raise exception 'not_manager';
  end if;
  delete from public.units where id = p_unit;
end;
$$;

-- A member picks their own units; a manager can do it for anyone in the group
create or replace function public.set_member_units(p_group uuid, p_user uuid, p_units uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.qg_is_admin(p_group::text)
     and not (p_user = auth.uid() and public.qg_is_member(p_group::text)) then
    raise exception 'not_allowed';
  end if;
  delete from public.unit_members
   where group_id = p_group and user_id = p_user and not (unit_id = any (p_units));
  insert into public.unit_members (unit_id, user_id, group_id)
  select u.id, p_user, p_group from public.units u
  where u.group_id = p_group and u.id = any (p_units)
  on conflict do nothing;
end;
$$;

create or replace function public.request_unit(p_group uuid, p_name text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := left(public.qg_clean_unit(p_name), 60);
begin
  if not public.qg_is_member(p_group::text) then
    raise exception 'not_allowed';
  end if;
  if public.qg_unit_match(v_name) = '' then
    raise exception 'empty_name';
  end if;
  insert into public.unit_requests (group_id, user_id, name)
  values (p_group, auth.uid(), v_name)
  on conflict (group_id, user_id) do update set name = excluded.name, created_at = now();
end;
$$;

-- p_unit: connect to that unit. p_add: put the requested name on the list and
-- connect to it. Neither: dismiss.
create or replace function public.resolve_unit_request(p_request uuid, p_unit uuid, p_add boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.unit_requests;
  v_unit uuid := p_unit;
begin
  select * into r from public.unit_requests where id = p_request for update;
  if r.id is null or not public.qg_is_admin(r.group_id::text) then
    raise exception 'not_manager';
  end if;
  if v_unit is null and p_add then
    perform public.add_units(r.group_id, array[r.name]);
    select id into v_unit from public.units
     where group_id = r.group_id
       and public.qg_unit_match(name) = public.qg_unit_match(r.name);
  end if;
  if v_unit is not null then
    insert into public.unit_members (unit_id, user_id, group_id)
    select u.id, r.user_id, r.group_id from public.units u
    where u.id = v_unit and u.group_id = r.group_id
    on conflict do nothing;
  end if;
  delete from public.unit_requests where id = r.id;
end;
$$;

revoke all on function
  public.qg_sync_unit_key(uuid, uuid), public.qg_unit_members_changed(),
  public.qg_move_unit_history(uuid, text, text)
  from public, anon, authenticated;
revoke all on function
  public.add_units(uuid, text[]), public.rename_unit(uuid, text),
  public.merge_units(uuid, uuid), public.delete_unit(uuid),
  public.set_member_units(uuid, uuid, uuid[]), public.request_unit(uuid, text),
  public.resolve_unit_request(uuid, uuid, boolean)
  from public, anon;
grant execute on function
  public.add_units(uuid, text[]), public.rename_unit(uuid, text),
  public.merge_units(uuid, uuid), public.delete_unit(uuid),
  public.set_member_units(uuid, uuid, uuid[]), public.request_unit(uuid, text),
  public.resolve_unit_request(uuid, uuid, boolean)
  to authenticated;

-- ------------------------------------------------------- existing groups --
-- Builds each list from what members typed. The most common spelling wins.

do $$
declare
  t record;
begin
  for t in
    select g.id as group_id, public.qg_clean_unit(m.unit_key) as name,
           btrim(m.unit_key) as typed, count(*) as n
    from public.group_members m
    join public.groups g on g.id = m.group_id
    where g.type in ('kindergarten', 'building')
      and public.qg_unit_match(m.unit_key) <> ''
      and btrim(m.unit_key) not in ('גן ילדים', 'Kindergarten')
      and not exists (select 1 from public.unit_members um
                      where um.group_id = m.group_id and um.user_id = m.user_id)
    group by 1, 2, 3
    order by n desc, name
  loop
    insert into public.units (group_id, name) values (t.group_id, left(t.name, 60))
    on conflict do nothing;
    perform public.qg_move_unit_history(t.group_id, t.typed, u.name)
    from public.units u
    where u.group_id = t.group_id
      and public.qg_unit_match(u.name) = public.qg_unit_match(left(t.name, 60));
  end loop;

  insert into public.unit_members (unit_id, user_id, group_id)
  select u.id, m.user_id, m.group_id
  from public.group_members m
  join public.units u on u.group_id = m.group_id
   and public.qg_unit_match(u.name) = public.qg_unit_match(left(public.qg_clean_unit(m.unit_key), 60))
  on conflict do nothing;
end;
$$;

drop trigger if exists qg_unit_members_changed on public.unit_members;
create trigger qg_unit_members_changed
  after insert or delete on public.unit_members
  for each row execute function public.qg_unit_members_changed();

-- Use the list's spelling for everyone who was matched
do $$
declare
  m record;
begin
  for m in select distinct group_id, user_id from public.unit_members loop
    perform public.qg_sync_unit_key(m.group_id, m.user_id);
  end loop;
end;
$$;

commit;
