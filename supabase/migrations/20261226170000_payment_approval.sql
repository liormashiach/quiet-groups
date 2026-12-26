-- קבוצות שקטות: only a manager, or whoever created the payment, can approve
-- that it was paid. Others can report that they paid, and nothing more.
begin;

-- Anything else in the update of someone who can't manage the payment is
-- ignored rather than refused: the app sends the reports of all the units
-- together, and a phone may hold an old copy of the others.
create or replace function public.qg_guard_payment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_sent jsonb := new.payment_proofs;
  v_proofs jsonb := case when jsonb_typeof(old.payment_proofs) = 'object'
    then old.payment_proofs else '{}' end;
  v_mine text[];
  v_unit text;
  v_proof jsonb;
begin
  if public.qg_manages_collection(old.id) then
    return new;
  end if;
  new := old;
  if jsonb_typeof(v_sent) is distinct from 'object' then
    return new;
  end if;

  -- Null when this person isn't linked to a child or an apartment
  select array_agg(u.name) into v_mine
    from public.unit_members um join public.units u on u.id = um.unit_id
   where um.group_id = old.group_id and um.user_id = auth.uid();

  for v_unit, v_proof in select * from jsonb_each(v_sent) loop
    continue when jsonb_typeof(v_proof) <> 'object'
      or v_unit <> all (v_mine)
      or v_proof is not distinct from v_proofs -> v_unit
      or coalesce(v_proof ->> 'updated_at', '')
           <= coalesce(v_proofs -> v_unit ->> 'updated_at', '')
      or v_proofs -> v_unit ->> 'status' = 'approved'
      or exists (
        select 1 from jsonb_array_elements_text(
          case when jsonb_typeof(old.paid_users) = 'array' then old.paid_users else '[]' end
        ) p
        where p = v_unit or starts_with(p, v_unit || '|')
      );
    v_proofs := v_proofs || jsonb_build_object(
      v_unit,
      (v_proof - 'approved_by' - 'approved_at') || '{"status": "pending_approval"}'
    );
  end loop;
  new.payment_proofs := v_proofs;
  return new;
end;
$$;
revoke all on function public.qg_guard_payment() from public, anon, authenticated;

drop trigger if exists qg_guard_payment on public.collections;
-- Only for changes made in the app, not from inside the database's functions
create trigger qg_guard_payment
  before update on public.collections
  for each row when (current_user = 'authenticated')
  execute function public.qg_guard_payment();

-- The app only offers this to the same people
drop policy if exists "only managers and the creator delete payments" on public.collections;
create policy "only managers and the creator delete payments" on public.collections
  as restrictive for delete to authenticated
  using (public.qg_manages_collection(id));

commit;
