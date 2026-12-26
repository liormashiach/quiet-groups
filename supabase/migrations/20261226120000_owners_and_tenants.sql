-- קבוצות שקטות: owners and tenants of an apartment (building groups).
--   Each person has a role in their apartment, and a payment is either for
--   whoever lives there or for owners only. Tenants can't see the latter.
begin;

-- Empty = not known yet. Such a person is treated as both.
alter table public.unit_members add column if not exists role text
  check (role in ('owner', 'tenant', 'owner_resident'));

alter table public.collections add column if not exists payer text not null
  default 'resident' check (payer in ('resident', 'owner'));

-- Whether someone with this role in an apartment should pay
create or replace function public.qg_owes(p_payer text, p_role text)
returns boolean language sql immutable set search_path = ''
as $$
  select p_role is distinct from case p_payer when 'owner' then 'tenant' else 'owner' end;
$$;

-- Owner-only payments: managers, the creator, and anyone linked to an
-- apartment who isn't only a tenant. Someone who hasn't chosen an apartment
-- yet may be a tenant, so they don't see them either.
create or replace function public.qg_sees_payment(p_group uuid, p_payer text, p_owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_payer <> 'owner'
    or p_owner = auth.uid()
    or public.qg_is_admin(p_group::text)
    or exists (
      select 1 from public.unit_members um
      where um.group_id = p_group and um.user_id = auth.uid()
        and public.qg_owes('owner', um.role)
    );
$$;
revoke all on function public.qg_sees_payment(uuid, text, uuid) from public, anon;
grant execute on function public.qg_sees_payment(uuid, text, uuid) to authenticated, service_role;

drop policy if exists "owner payments are hidden from tenants" on public.collections;
create policy "owner payments are hidden from tenants" on public.collections
  as restrictive for all to authenticated
  using (public.qg_sees_payment(group_id, payer, owner_id));

-- The amounts of a payment that is hidden are hidden too
drop policy if exists "read amounts you manage or owe" on public.collection_amounts;
create policy "read amounts you manage or owe" on public.collection_amounts
  for select to authenticated using (
    public.qg_manages_collection(collection_id)
    or (
      exists (
        select 1 from public.unit_members um
        where um.unit_id = collection_amounts.unit_id and um.user_id = auth.uid()
      )
      and exists (
        select 1 from public.collections c where c.id = collection_amounts.collection_id
      )
    )
  );

-- p_roles: { "<unit id>": "tenant" }. Older versions of the app don't send it.
drop function if exists public.set_member_units(uuid, uuid, uuid[]);
create or replace function public.set_member_units(
  p_group uuid, p_user uuid, p_units uuid[], p_roles jsonb default '{}'
)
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
  insert into public.unit_members as x (unit_id, user_id, group_id, role)
  select u.id, p_user, p_group, p_roles ->> u.id::text from public.units u
  where u.group_id = p_group and u.id = any (p_units)
  on conflict (unit_id, user_id) do update set role = coalesce(excluded.role, x.role);
end;
$$;
revoke all on function public.set_member_units(uuid, uuid, uuid[], jsonb) from public, anon;
grant execute on function public.set_member_units(uuid, uuid, uuid[], jsonb) to authenticated;

-- A manager sets anyone's role. Others fill in their own once, if it's missing.
create or replace function public.set_unit_role(p_unit uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.unit_members;
begin
  select * into m from public.unit_members
    where unit_id = p_unit and user_id = p_user for update;
  if m.unit_id is null then
    raise exception 'not_allowed';
  end if;
  if not public.qg_is_admin(m.group_id::text) then
    if p_user is distinct from auth.uid() or not public.qg_is_member(m.group_id::text) then
      raise exception 'not_allowed';
    end if;
    if m.role is not null then
      raise exception 'locked';
    end if;
  end if;
  update public.unit_members set role = p_role
   where unit_id = p_unit and user_id = p_user;
end;
$$;
revoke all on function public.set_unit_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_unit_role(uuid, uuid, text) to authenticated;

-- As before, and the roles move too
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
  insert into public.unit_members as x (unit_id, user_id, group_id, role)
  select b.id, user_id, group_id, role from public.unit_members where unit_id = a.id
  on conflict (unit_id, user_id) do update set role = coalesce(x.role, excluded.role);
  delete from public.units where id = a.id;
end;
$$;

-- Automatic reminders: only the people who should pay. Otherwise the same as in
-- 20261226063136_rotations_in_reminders.sql.
CREATE OR REPLACE FUNCTION public.qg_due_reminders(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select um.group_id, um.user_id, u.id as unit_id, u.name, um.role
    from public.unit_members um
    join public.units u on u.id = um.unit_id
    union
    select m.group_id, m.user_id, null::uuid,
      coalesce(
        nullif(m.unit_key, ''),
        nullif(nullif(m.badge, 'חבר קבוצה'), ''),
        m.name
      ), null::text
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
      and public.qg_owes(c.payer, u.role)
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
    union all
    -- Rotations: the turn that starts in the window, for whoever holds it
    select rt.group_id, rt.assignee_id, 'rotations', ro.title, rt.starts_on,
      to_char(ro.handoff_time, 'HH24:MI'), null, null, null
    from public.rotation_turns rt
    join public.rotations ro on ro.id = rt.rotation_id
    where rt.starts_on between p_from and p_to
      and rt.status = 'scheduled'
      and ro.is_active
      and rt.assignee_id is not null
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
$function$;

commit;
