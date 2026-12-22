-- ============================================================================
-- Evernest — RLS policy & RPC fix (run ONCE in the Supabase SQL Editor)
--
-- Fixes two live bugs (confirmed against a real project on 2026-12-22):
--
--   1. 42P17 "infinite recursion detected in policy for relation \"world_members\""
--      The old world_members_select policy queried the world_members table
--      inside its own policy expression, so EVERY query touching memberships
--      (worlds / world_members / world_state / memories) failed. This is why
--      the game kept showing the setup screen and could never enter a world.
--
--   2. 42702 'column reference "world_id" is ambiguous' when calling join_world.
--      The function RETURNS TABLE (world_id uuid, ...) — that output parameter
--      is a PL/pgSQL variable, and "on conflict (world_id, user_id)" could not
--      tell whether world_id meant the variable or the table column.
--
-- Safe to re-run: everything drops + recreates, no data is touched.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Helper: "am I a member of world w?" — SECURITY DEFINER so the inner
-- membership lookup bypasses RLS and cannot recurse into the policy itself.
-- Still strictly user-scoped: it only answers for auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.is_world_member(w uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.world_members m
    where m.world_id = w
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_world_owner(w uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.worlds x
    where x.id = w
      and x.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_world_member(uuid) from public, anon;
revoke all on function public.is_world_owner(uuid) from public, anon;
grant execute on function public.is_world_member(uuid) to authenticated;
grant execute on function public.is_world_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS policies (drop + recreate with the recursion-free helpers)
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.worlds        enable row level security;
alter table public.world_members enable row level security;
alter table public.world_state   enable row level security;
alter table public.memories      enable row level security;

-- profiles: everyone authenticated can see names/appearance (partner view)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated with check (auth.uid() = profiles.id);

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (auth.uid() = profiles.id)
  with check (auth.uid() = profiles.id);

-- worlds: visible to members only
drop policy if exists worlds_select on public.worlds;
create policy worlds_select on public.worlds
  for select to authenticated
  using (public.is_world_member(worlds.id));

drop policy if exists worlds_insert on public.worlds;
create policy worlds_insert on public.worlds
  for insert to authenticated with check (auth.uid() = worlds.owner_id);

drop policy if exists worlds_update on public.worlds;
create policy worlds_update on public.worlds
  for update to authenticated
  using (public.is_world_member(worlds.id))
  with check (public.is_world_member(worlds.id));

drop policy if exists worlds_delete on public.worlds;
create policy worlds_delete on public.worlds
  for delete to authenticated
  using (public.is_world_owner(worlds.id));

-- world_members: THE FIX — the policy no longer queries world_members directly
drop policy if exists world_members_select on public.world_members;
create policy world_members_select on public.world_members
  for select to authenticated
  using (public.is_world_member(world_members.world_id));

drop policy if exists world_members_delete on public.world_members;
create policy world_members_delete on public.world_members
  for delete to authenticated using (
    auth.uid() = world_members.user_id
    or public.is_world_owner(world_members.world_id)
  );

-- world_state: shared world state, readable/writable by members
drop policy if exists world_state_select on public.world_state;
create policy world_state_select on public.world_state
  for select to authenticated
  using (public.is_world_member(world_state.world_id));

drop policy if exists world_state_insert on public.world_state;
create policy world_state_insert on public.world_state
  for insert to authenticated with check (
    public.is_world_member(world_state.world_id)
  );

drop policy if exists world_state_update on public.world_state;
create policy world_state_update on public.world_state
  for update to authenticated
  using (public.is_world_member(world_state.world_id))
  with check (public.is_world_member(world_state.world_id));

-- memories: shared journal, authored by members
drop policy if exists memories_select on public.memories;
create policy memories_select on public.memories
  for select to authenticated
  using (public.is_world_member(memories.world_id));

drop policy if exists memories_insert on public.memories;
create policy memories_insert on public.memories
  for insert to authenticated with check (
    auth.uid() = memories.author_id
    and public.is_world_member(memories.world_id)
  );

drop policy if exists memories_delete on public.memories;
create policy memories_delete on public.memories
  for delete to authenticated using (
    auth.uid() = memories.author_id
    or public.is_world_owner(memories.world_id)
  );

-- ---------------------------------------------------------------------------
-- RPC fix: join_world — SAME signature (world_id, world_name), so the game
-- client needs no change. The INSERT now avoids naming "world_id" in the
-- conflict target (that is what raised 42702).
-- ---------------------------------------------------------------------------
create or replace function public.join_world(p_invite_code text)
returns table (world_id uuid, world_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  wid   uuid;
  wname text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select w.id, w.name into wid, wname
    from public.worlds w
    where w.invite_code = upper(trim(p_invite_code))
    limit 1;
  if wid is null then
    raise exception 'Invalid invite code';
  end if;
  -- Column order of world_members is (world_id, user_id, role); "on conflict
  -- do nothing" without a target catches the (world_id, user_id) PK too.
  insert into public.world_members
    select wid, auth.uid(), 'member'
    on conflict do nothing;
  return query select wid, wname;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges (same safety net as 001_init.sql / 002_grants.sql)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

notify pgrst, 'reload schema';

-- Done. Restart the game (hard-refresh the page) — no further steps needed.
