-- קבוצות שקטות: replacing a tenant.
--   1. A new invite code, so an old link stops working
--   2. A member chooses their unit once; later only a manager can change it
--   3. Replacing the people of an apartment, and what they still owed
begin;

-- 1. Invite code -------------------------------------------------------------

-- Old links keep opening the group for people who are already in it
create table if not exists public.old_invite_codes (
  code text primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  replaced_at timestamptz not null default now()
);
create index if not exists old_invite_codes_group_idx on public.old_invite_codes (group_id);
alter table public.old_invite_codes enable row level security;
revoke all on public.old_invite_codes from anon, authenticated;
grant select on public.old_invite_codes to authenticated;
drop policy if exists "members read old codes" on public.old_invite_codes;
create policy "members read old codes" on public.old_invite_codes
  for select to authenticated using (public.qg_is_member(group_id::text));

create or replace function public.replace_invite_code(p_group uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I
  v_bytes bytea;
  v_code text;
  v_old text;
begin
  if not public.qg_is_admin(p_group::text) then
    raise exception 'not_manager';
  end if;
  select invite_code into v_old from public.groups where id = p_group for update;
  loop
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select 'QG-' || string_agg(substr(v_letters, get_byte(v_bytes, i) % 32 + 1, 1), '')
      into v_code from generate_series(0, 5) i;
    exit when not exists (select 1 from public.groups where invite_code = v_code)
      and not exists (select 1 from public.old_invite_codes where code = v_code);
  end loop;
  if v_old is not null then
    insert into public.old_invite_codes (code, group_id) values (v_old, p_group)
    on conflict (code) do nothing;
  end if;
  update public.groups set invite_code = v_code where id = p_group;
  return v_code;
end;
$$;
revoke all on function public.replace_invite_code(uuid) from public, anon;
grant execute on function public.replace_invite_code(uuid) to authenticated;

-- 2. Choosing a unit ---------------------------------------------------------

create or replace function public.set_member_units(p_group uuid, p_user uuid, p_units uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.qg_is_admin(p_group::text) then
    if p_user is distinct from auth.uid() or not public.qg_is_member(p_group::text) then
      raise exception 'not_allowed';
    end if;
    -- Two taps at once must not both count as the first choice
    perform 1 from public.group_members
      where group_id = p_group and user_id = p_user for update;
    if exists (
      select 1 from public.unit_members where group_id = p_group and user_id = p_user
    ) then
      raise exception 'locked';
    end if;
  end if;
  delete from public.unit_members
   where group_id = p_group and user_id = p_user and not (unit_id = any (p_units));
  insert into public.unit_members (unit_id, user_id, group_id)
  select u.id, p_user, p_group from public.units u
  where u.group_id = p_group and u.id = any (p_units)
  on conflict do nothing;
end;
$$;

-- 3. Replacing tenants -------------------------------------------------------

-- What people who left still owe. The payment itself is marked exempt for the
-- unit, so the next tenants don't see a debt that isn't theirs. Managers only.
create table if not exists public.former_debts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  collection_id uuid references public.collections(id) on delete set null,
  unit_id uuid references public.units(id) on delete set null,
  unit_name text not null,
  debtor text not null,
  title text not null,
  amount numeric(10, 2) not null,
  due_date date,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index if not exists former_debts_group_idx on public.former_debts (group_id);
create index if not exists former_debts_collection_idx on public.former_debts (collection_id);
create index if not exists former_debts_unit_idx on public.former_debts (unit_id);
alter table public.former_debts enable row level security;
revoke all on public.former_debts from anon, authenticated;
grant select on public.former_debts to authenticated;
drop policy if exists "managers read former debts" on public.former_debts;
create policy "managers read former debts" on public.former_debts
  for select to authenticated using (public.qg_is_admin(group_id::text));

create or replace function public.qg_is_unit_paid(p_paid jsonb, p_unit text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_paid) = 'array' then p_paid else '[]' end) e
    where split_part(e, '|', 1) = p_unit
  );
$$;

-- p_users leave the unit. They also leave the group, unless they are managers
-- or have another unit in it. p_debts: unpaid payments that stay p_debtor's.
create or replace function public.replace_tenants(
  p_unit uuid, p_users uuid[], p_debts uuid[], p_debtor text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v public.units;
  v_debtor text := left(btrim(replace(coalesce(p_debtor, ''), '|', ' ')), 80);
  v_leaving uuid[];
  v_debts int;
begin
  select * into v from public.units where id = p_unit for update;
  if v.id is null or not public.qg_is_admin(v.group_id::text) then
    raise exception 'not_manager';
  end if;

  perform 1 from public.collections
    where id = any (p_debts) and group_id = v.group_id for update;
  with owed as (
    insert into public.former_debts
      (group_id, collection_id, unit_id, unit_name, debtor, title, amount, due_date)
    select v.group_id, c.id, v.id, v.name, coalesce(nullif(v_debtor, ''), v.name),
      c.title, coalesce(a.amount, c.amount), c.due_date
    from public.collections c
    left join public.collection_amounts a on a.collection_id = c.id and a.unit_id = v.id
    where c.id = any (p_debts) and c.group_id = v.group_id
      and coalesce(a.amount, c.amount) > 0
      and not public.qg_is_unit_paid(c.paid_users, v.name)
    returning collection_id
  ), exempted as (
    insert into public.collection_amounts (collection_id, unit_id, group_id, amount)
    select collection_id, v.id, v.group_id, 0 from owed
    on conflict (collection_id, unit_id) do update set amount = 0
    returning collection_id
  )
  select count(*) into v_debts from exempted;
  update public.collections c set amounts_changed_at = now()
   where c.id = any (p_debts) and c.group_id = v.group_id;

  delete from public.unit_members where unit_id = v.id and user_id = any (p_users);
  select coalesce(array_agg(gm.user_id), '{}') into v_leaving
    from public.group_members gm
   where gm.group_id = v.group_id and gm.user_id = any (p_users)
     and gm.role is distinct from 'admin'
     and not exists (
       select 1 from public.unit_members um
       where um.group_id = v.group_id and um.user_id = gm.user_id
     );
  delete from public.event_rsvps r using public.events e
   where e.id = r.event_id and r.group_id = v.group_id and r.user_id = any (v_leaving)
     and e.event_date >= (now() at time zone 'Asia/Jerusalem')::date;
  delete from public.group_members
   where group_id = v.group_id and user_id = any (v_leaving);

  return jsonb_build_object('left', to_jsonb(v_leaving), 'debts', v_debts);
end;
$$;
revoke all on function public.replace_tenants(uuid, uuid[], uuid[], text) from public, anon;
grant execute on function public.replace_tenants(uuid, uuid[], uuid[], text) to authenticated;

-- p_paid: the money arrived, so the payment is marked as paid for the unit.
-- Otherwise the debt is dropped and the unit stays exempt.
create or replace function public.close_former_debt(p_debt uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  d public.former_debts;
  c public.collections;
  v_unit text;
begin
  select * into d from public.former_debts where id = p_debt for update;
  if d.id is null or not public.qg_is_admin(d.group_id::text) then
    raise exception 'not_manager';
  end if;
  if d.settled_at is not null then
    return;
  end if;
  if not p_paid then
    delete from public.former_debts where id = d.id;
    return;
  end if;

  update public.former_debts set settled_at = now() where id = d.id;
  select * into c from public.collections where id = d.collection_id for update;
  select name into v_unit from public.units where id = d.unit_id;
  if c.id is null or v_unit is null or public.qg_is_unit_paid(c.paid_users, v_unit) then
    return;
  end if;
  insert into public.collection_amounts (collection_id, unit_id, group_id, amount, paid_amount)
  values (c.id, d.unit_id, d.group_id, nullif(d.amount, c.amount), d.amount)
  on conflict (collection_id, unit_id)
    do update set amount = excluded.amount, paid_amount = excluded.paid_amount;
  update public.collections
     set paid_users = coalesce(paid_users, '[]'::jsonb) || to_jsonb(v_unit || '|' || d.debtor),
         amounts_changed_at = now()
   where id = c.id;
end;
$$;
revoke all on function public.close_former_debt(uuid, boolean) from public, anon;
grant execute on function public.close_former_debt(uuid, boolean) to authenticated;

-- As before, and open debts move too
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
  insert into public.collection_amounts as x (collection_id, unit_id, group_id, amount, paid_amount)
  select collection_id, b.id, group_id, amount, paid_amount
    from public.collection_amounts where unit_id = a.id
  on conflict (collection_id, unit_id) do update
    set amount = coalesce(x.amount, excluded.amount),
        paid_amount = coalesce(x.paid_amount, excluded.paid_amount);
  update public.former_debts set unit_id = b.id where unit_id = a.id;
  insert into public.unit_members (unit_id, user_id, group_id)
  select b.id, user_id, group_id from public.unit_members where unit_id = a.id
  on conflict do nothing;
  delete from public.units where id = a.id;
end;
$$;

commit;
