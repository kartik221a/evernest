-- ============================================================================
-- Evernest — initial schema (run once in the Supabase SQL Editor)
-- Creates: profiles, worlds, world_members, world_state, memories
--          + RLS policies + RPCs (create_world / join_world) + triggers
-- Safe to re-run: everything uses IF NOT EXISTS / OR REPLACE.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player',
  appearance   jsonb,
  world_id     uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- worlds
create table if not exists public.worlds (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our Nest',
  owner_id    uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  created_at  timestamptz not null default now()
);

create index if not exists worlds_owner_idx on public.worlds (owner_id);

-- ---------------------------------------------------------------- world_members
create table if not exists public.world_members (
  world_id  uuid not null references public.worlds(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (world_id, user_id)
);

create index if not exists world_members_user_idx on public.world_members (user_id);

-- ---------------------------------------------------------------- world_state
-- One authoritative row per world. The multiplayer server merges JSON sections
-- (inventory / home / quests / regions / discoveries / unlocks) server-side.
create table if not exists public.world_state (
  world_id   uuid primary key references public.worlds(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- memories
create table if not exists public.memories (
  id         uuid primary key default gen_random_uuid(),
  world_id   uuid not null references public.worlds(id) on delete cascade,
  author_id  uuid not null references auth.users(id) on delete cascade,
  kind       text not null default 'note' check (kind in ('note','photo')),
  title      text not null default '',
  body       text not null default '',
  photo      text,
  created_at timestamptz not null default now()
);

create index if not exists memories_world_created_idx on public.memories (world_id, created_at desc);

-- ---------------------------------------------------------------- triggers
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists world_state_touch on public.world_state;
create trigger world_state_touch before update on public.world_state
  for each row execute function public.touch_updated_at();

-- New auth user -> profile with a display name from signup metadata
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'name', ''),
      split_part(new.email, '@', 1),
      'Player'
    )
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- RPCs
create or replace function public.create_world(p_name text)
returns table (world_id uuid, world_name text, invite_code text)
language plpgsql security definer set search_path = public as $$
declare
  wid  uuid;
  code text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  while exists (select 1 from public.worlds w where w.invite_code = code) loop
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end loop;
  insert into public.worlds (name, owner_id, invite_code)
    values (coalesce(nullif(trim(p_name), ''), 'Our Nest'), auth.uid(), code)
    returning id into wid;
  insert into public.world_members (world_id, user_id, role)
    values (wid, auth.uid(), 'owner');
  insert into public.world_state (world_id, data) values (wid, '{}'::jsonb);
  return query select wid, w.name, code from public.worlds w where w.id = wid;
end $$;

create or replace function public.join_world(p_invite_code text)
returns table (world_id uuid, world_name text)
language plpgsql security definer set search_path = public as $$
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
  -- NOTE: do not name "world_id" in the conflict target — the RETURNS TABLE
  -- output parameter of the same name makes that reference ambiguous (42702).
  -- Column order of world_members is (world_id, user_id, role).
  insert into public.world_members
    select wid, auth.uid(), 'member'
    on conflict do nothing;
  return query select wid, wname;
end $$;

-- ---------------------------------------------------------------- helpers
-- Membership/ownership checks used by the RLS policies below. SECURITY DEFINER
-- lets the inner lookup bypass RLS, which keeps policies on world_members from
-- recursing into themselves (42P17 "infinite recursion detected in policy").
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

-- ---------------------------------------------------------------- RLS
alter table public.profiles     enable row level security;
alter table public.worlds       enable row level security;
alter table public.world_members enable row level security;
alter table public.world_state  enable row level security;
alter table public.memories     enable row level security;

-- profiles: everyone authenticated can see names/appearance (needed for the partner view)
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

-- world_members: members can see co-members; joins happen via join_world RPC
-- (the policy must NOT query world_members itself — that recursed infinitely)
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

-- world_state: world members read/write shared state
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

-- ---------------------------------------------------------------- privileges
-- The SQL Editor runs as the `postgres` role; on newer Supabase projects the
-- default privileges may not be attached to it, so grant the table privileges
-- explicitly. This is safe because RLS above still restricts what each role
-- can actually read and write.
grant usage on schema public to anon, authenticated;

grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

-- Make sure tables created in the future get privileges too.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

notify pgrst, 'reload schema';

-- Done. Restart the game client and press "Retry connection".
