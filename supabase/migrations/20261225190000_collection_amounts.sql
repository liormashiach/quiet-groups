-- קבוצות שקטות: a different amount for some units (children / apartments).
-- collections.amount stays the regular amount. Only exceptions are stored here,
-- in a table of their own, because a lower amount can be sensitive: managers and
-- the payment's creator read all of them, everyone else only their own unit's.
begin;

create table if not exists public.collection_amounts (
  collection_id uuid not null references public.collections(id) on delete cascade,
  unit_id uuid not null,
  group_id uuid not null,
  -- Instead of the regular amount. 0 = exempt, empty = regular.
  amount numeric(10, 2) check (amount >= 0 and amount < 1000000),
  -- What it was when marked as paid, so later changes don't rewrite the past
  paid_amount numeric(10, 2),
  primary key (collection_id, unit_id),
  foreign key (unit_id, group_id) references public.units(id, group_id) on delete cascade,
  check (amount is not null or paid_amount is not null)
);
create index if not exists collection_amounts_group_idx on public.collection_amounts (group_id);
create index if not exists collection_amounts_unit_idx on public.collection_amounts (unit_id, group_id);

-- What everyone may know: how many units are exempt (not which), so that
-- "12 of 15 paid" is right, and that something changed, so apps reload.
alter table public.collections
  add column if not exists exempt_count int not null default 0,
  add column if not exists amounts_changed_at timestamptz;

create or replace function public.qg_manages_collection(p_collection uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.collections c
    where c.id = p_collection
      and (
        public.qg_is_admin(c.group_id::text)
        or (c.owner_id = auth.uid() and public.qg_is_member(c.group_id::text))
      )
  );
$$;
revoke all on function public.qg_manages_collection(uuid) from public, anon;
grant execute on function public.qg_manages_collection(uuid) to authenticated, service_role;

alter table public.collection_amounts enable row level security;
revoke all on public.collection_amounts from anon, authenticated;
grant select on public.collection_amounts to authenticated;
drop policy if exists "read amounts you manage or owe" on public.collection_amounts;
create policy "read amounts you manage or owe" on public.collection_amounts
  for select to authenticated using (
    public.qg_manages_collection(collection_id)
    or exists (
      select 1 from public.unit_members um
      where um.unit_id = collection_amounts.unit_id and um.user_id = auth.uid()
    )
  );

-- Replaces the exceptions of one or more payments (a whole series at once).
-- p_amounts: { "<unit id>": 450, "<unit id>": 0 }; units left out are regular.
create or replace function public.set_collection_amounts(p_collections uuid[], p_amounts jsonb)
returns setof public.collections
language plpgsql security definer set search_path = ''
as $$
declare
  c record;
begin
  if jsonb_typeof(p_amounts) is distinct from 'object' then
    raise exception 'bad_amounts';
  end if;
  if exists (
    select 1 from unnest(p_collections) x where not public.qg_manages_collection(x)
  ) then
    raise exception 'not_manager';
  end if;

  for c in
    select id, group_id from public.collections where id = any (p_collections) for update
  loop
    delete from public.collection_amounts a
     where a.collection_id = c.id and a.paid_amount is null
       and not p_amounts ? a.unit_id::text;
    update public.collection_amounts a set amount = null
     where a.collection_id = c.id and a.paid_amount is not null
       and not p_amounts ? a.unit_id::text;
    insert into public.collection_amounts (collection_id, unit_id, group_id, amount)
    select c.id, u.id, u.group_id, e.value::numeric
      from jsonb_each_text(p_amounts) e
      join public.units u on u.id::text = e.key and u.group_id = c.group_id
     where e.value is not null
    on conflict (collection_id, unit_id) do update set amount = excluded.amount;
    update public.collections set amounts_changed_at = now() where id = c.id;
  end loop;

  return query select * from public.collections where id = any (p_collections);
end;
$$;
revoke all on function public.set_collection_amounts(uuid[], jsonb) from public, anon;
grant execute on function public.set_collection_amounts(uuid[], jsonb) to authenticated;

create or replace function public.qg_count_exempt()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_op = 'DELETE' then v_id := old.collection_id; else v_id := new.collection_id; end if;
  update public.collections c set exempt_count = x.n
    from (
      select count(*)::int as n from public.collection_amounts
      where collection_id = v_id and amount = 0 and paid_amount is null
    ) x
   where c.id = v_id and c.exempt_count <> x.n;
  return null;
end;
$$;
revoke all on function public.qg_count_exempt() from public, anon, authenticated;
drop trigger if exists qg_count_exempt on public.collection_amounts;
create trigger qg_count_exempt
  after insert or update or delete on public.collection_amounts
  for each row execute function public.qg_count_exempt();

-- When a unit is marked as paid, remember how much
create or replace function public.qg_record_paid_amount()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_old text[];
  v_new text[];
begin
  select coalesce(array_agg(split_part(e, '|', 1)), '{}') into v_old
    from jsonb_array_elements_text(
      case when jsonb_typeof(old.paid_users) = 'array' then old.paid_users else '[]' end) e;
  select coalesce(array_agg(split_part(e, '|', 1)), '{}') into v_new
    from jsonb_array_elements_text(
      case when jsonb_typeof(new.paid_users) = 'array' then new.paid_users else '[]' end) e;

  insert into public.collection_amounts as a (collection_id, unit_id, group_id, paid_amount)
  select new.id, u.id, u.group_id, new.amount
    from public.units u
   where u.group_id = new.group_id and u.name = any (v_new) and u.name <> all (v_old)
  on conflict (collection_id, unit_id)
    do update set paid_amount = coalesce(a.amount, excluded.paid_amount);

  delete from public.collection_amounts a using public.units u
   where a.collection_id = new.id and a.unit_id = u.id and a.amount is null
     and u.name = any (v_old) and u.name <> all (v_new);
  update public.collection_amounts a set paid_amount = null from public.units u
   where a.collection_id = new.id and a.unit_id = u.id
     and u.name = any (v_old) and u.name <> all (v_new);
  return null;
end;
$$;
revoke all on function public.qg_record_paid_amount() from public, anon, authenticated;
drop trigger if exists qg_record_paid_amount on public.collections;
-- Only for changes made in the app: renaming or merging units also rewrites
-- paid_users, from inside functions that run as their owner
create trigger qg_record_paid_amount
  after update of paid_users on public.collections
  for each row
  when (current_user = 'authenticated' and old.paid_users is distinct from new.paid_users)
  execute function public.qg_record_paid_amount();

-- Payments already marked as paid
insert into public.collection_amounts (collection_id, unit_id, group_id, paid_amount)
select distinct c.id, u.id, u.group_id, c.amount
  from public.collections c
  cross join lateral jsonb_array_elements_text(
    case when jsonb_typeof(c.paid_users) = 'array' then c.paid_users else '[]' end) e
  join public.units u on u.group_id = c.group_id and u.name = split_part(e, '|', 1)
on conflict do nothing;

-- As before, and the amounts move too. p_into's own amounts win.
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
  insert into public.unit_members (unit_id, user_id, group_id)
  select b.id, user_id, group_id from public.unit_members where unit_id = a.id
  on conflict do nothing;
  delete from public.units where id = a.id;
end;
$$;

-- Automatic reminders: each unit's own amount, and none for exempt units.
-- Otherwise the same as in 20261225130000_reminders.sql.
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
    select um.group_id, um.user_id, u.id as unit_id, u.name
    from public.unit_members um
    join public.units u on u.id = um.unit_id
    union
    select m.group_id, m.user_id, null::uuid,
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
      null, coalesce(own.amount, c.amount), u.name, null
    from public.collections c
    join unit u on u.group_id = c.group_id
    left join public.collection_amounts own
      on own.collection_id = c.id and own.unit_id = u.unit_id
    where c.due_date between p_from and p_to
      and own.amount is distinct from 0 -- exempt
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

commit;
