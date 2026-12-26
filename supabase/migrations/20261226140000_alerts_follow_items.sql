-- קבוצות שקטות: deleting a task, event, payment or rotation also removes the
-- alerts about it from everyone's bell. Safe to run more than once.
begin;

-- What the alert is about. Empty for alerts that aren't about one item (for
-- example a joining member, or an automatic reminder that lists several).
alter table public.notifications add column if not exists item_id uuid;
create index if not exists notifications_item_idx
  on public.notifications (item_id) where item_id is not null;

-- People can't delete alerts of others, so the database does it
create or replace function public.qg_remove_item_alerts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.notifications n
  where n.item_id = old.id and n.group_id = old.group_id;
  return null;
end;
$$;
revoke all on function public.qg_remove_item_alerts() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['tasks', 'events', 'collections', 'rotations'] loop
    execute format('drop trigger if exists qg_remove_item_alerts on public.%I', t);
    execute format(
      'create trigger qg_remove_item_alerts after delete on public.%I
       for each row execute function public.qg_remove_item_alerts()', t);
  end loop;
end $$;

-- Once: task alerts from before this update, when their task no longer exists
delete from public.notifications n
where n.item_id is null
  and n.tab = 'tasks'
  and n.reminder_on is null
  and not exists (
    select 1 from public.tasks t
    where t.group_id = n.group_id
      and strpos(n.message, btrim(t.title)) > 0
  );

commit;
