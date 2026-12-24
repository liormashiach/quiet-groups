-- קבוצות שקטות: security fixes. Run after user_ids_and_push.

-- ---------------------------------------------------------------- helper --

create or replace function public.qg_is_admin(p_group text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.user_id = auth.uid()
      and gm.group_id::text = p_group
      and gm.role = 'admin'
  );
$$;
revoke all on function public.qg_is_admin(text) from public, anon;
grant execute on function public.qg_is_admin(text) to authenticated, service_role;

-- ----------------------------------------------------------------- tasks --
-- Was open to everyone, even without signing in. Now: the group's members.

drop policy if exists "Allow all actions on tasks" on public.tasks;
drop policy if exists "Enable all access for tasks for authenticated users" on public.tasks;
drop policy if exists "members use group tasks" on public.tasks;
create policy "members use group tasks" on public.tasks
  for all to authenticated
  using (public.qg_is_member(group_id::text))
  with check (public.qg_is_member(group_id::text));

-- The app already listens for live task changes, but the table wasn't sending any
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime'
                       and schemaname = 'public' and tablename = 'tasks') then
    alter publication supabase_realtime add table public.tasks;
  end if;
end;
$$;

-- --------------------------------------------------------- group members --
-- Joining only through join_group_by_code / create_group_with_admin. Before,
-- anyone signed in could add themselves to any group, even as a manager.

drop policy if exists "Authenticated users can insert own membership" on public.group_members;

-- Members can still edit their own unit and relation, but only a manager can
-- change a role, and nobody can move a membership to another group or person.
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
  return new;
end;
$$;
drop trigger if exists qg_protect_membership on public.group_members;
create trigger qg_protect_membership
  before update on public.group_members
  for each row execute function public.qg_protect_membership();

-- Removing a member had no rule, so it silently did nothing
drop policy if exists "managers remove members" on public.group_members;
create policy "managers remove members" on public.group_members
  for delete to authenticated using (public.qg_is_admin(group_id::text));

-- ---------------------------------------------------------------- groups --

-- Groups are created through create_group_with_admin
drop policy if exists "groups_insert_authenticated" on public.groups;

-- Deleting a group had no rule either. This also deletes everything in it.
drop policy if exists "managers delete own groups" on public.groups;
create policy "managers delete own groups" on public.groups
  for delete to authenticated using (public.qg_is_admin(id::text));

-- -------------------------------------------------------------- profiles --
-- New users couldn't get a profile, and without one they can't create a group

drop policy if exists "Users can create own profile" on public.profiles;
create policy "Users can create own profile" on public.profiles
  for insert to authenticated with check (id = auth.uid());

-- --------------------------------------------------- payment screenshots --
-- A private bucket. Files are stored as <group id>/<collection id>/<file>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 10485760, array['image/*'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "members upload payment proofs" on storage.objects;
create policy "members upload payment proofs" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'payment-proofs'
    and public.qg_is_member((storage.foldername(name))[1])
  );

-- Only whoever uploaded it, the group's managers and the collection's creator
drop policy if exists "view payment proofs" on storage.objects;
create policy "view payment proofs" on storage.objects
  for select to authenticated using (
    bucket_id = 'payment-proofs'
    and (
      owner_id = auth.uid()::text
      or public.qg_is_admin((storage.foldername(name))[1])
      or exists (
        select 1 from public.collections c
        where c.group_id::text = (storage.foldername(objects.name))[1]
          and c.id::text = (storage.foldername(objects.name))[2]
          and c.owner_id = auth.uid()
      )
    )
  );

-- ------------------------------------------------- existing helper function --
-- Supabase's security check flags it as callable without signing in

alter function public.is_member_of_group(uuid) set search_path = public;
revoke execute on function public.is_member_of_group(uuid) from public, anon;
grant execute on function public.is_member_of_group(uuid) to authenticated, service_role;
