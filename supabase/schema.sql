-- KTB Lift database setup.
-- Paste this whole file into Supabase > SQL Editor > New query, and press Run.
-- Run it on a fresh project. It is safe to run again.


-- Profiles: one per person, created automatically when they sign up.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text default '',
  photo text default '',          -- small JPEG data URL
  bw text default '',
  height text default '',
  goal text default '',
  prs jsonb default '{}'::jsonb,  -- {bench, squat, deadlift, ohp}
  updated_at timestamptz default now()
);

-- Groups (a lifting crew) and who is in them.
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz default now()
);

create table if not exists public.group_members (
  group_id uuid references public.groups on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role text not null default 'member' check (role in ('member','leader')),
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  title text not null,
  type text default '',
  intensity text default '',
  muscles text[] default '{}',
  days text[] default '{}',       -- Mon..Sun
  exercises text default '',      -- the workout exactly as pasted from the group text
  notes text default '',
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  name text not null,
  address text default '',
  created_at timestamptz default now(),
  unique (group_id, name)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  date date not null,
  time text not null,             -- HH:MM, local time
  location text not null,
  address text default '',
  workout_id uuid references public.workouts on delete set null,
  note text default '',
  updated_at timestamptz default now()
);

-- New sign-up gets a profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers used by the access rules.
create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;
create or replace function public.is_leader(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid() and role = 'leader');
$$;
create or replace function public.shares_group(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
                 where a.user_id = auth.uid() and b.user_id = other);
$$;

-- Create a group: you become its leader.
create or replace function public.create_group(group_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into groups (name, created_by) values (trim(group_name), auth.uid()) returning id into g;
  insert into group_members (group_id, user_id, role) values (g, auth.uid(), 'leader');
  return g;
end $$;

-- Join a group with its invite code.
create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into g from groups where invite_code = upper(trim(code));
  if g is null then raise exception 'That invite code is not valid'; end if;
  insert into group_members (group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- Leader makes a new invite code (old links stop working).
create or replace function public.reset_invite(g uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
begin
  if not is_leader(g) then raise exception 'Only a leader can do that'; end if;
  update groups set invite_code = c where id = g;
  return c;
end $$;

-- Access rules.
alter table public.profiles      enable row level security;
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
alter table public.workouts      enable row level security;
alter table public.locations     enable row level security;
alter table public.sessions      enable row level security;

drop policy if exists "profile read"   on public.profiles;
drop policy if exists "profile update" on public.profiles;
create policy "profile read"   on public.profiles for select to authenticated using (id = auth.uid() or public.shares_group(id));
create policy "profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "group read"   on public.groups;
drop policy if exists "group update" on public.groups;
drop policy if exists "group delete" on public.groups;
create policy "group read"   on public.groups for select to authenticated using (public.is_member(id));
create policy "group update" on public.groups for update to authenticated using (public.is_leader(id)) with check (public.is_leader(id));
create policy "group delete" on public.groups for delete to authenticated using (public.is_leader(id));

drop policy if exists "members read"   on public.group_members;
drop policy if exists "members update" on public.group_members;
drop policy if exists "members delete" on public.group_members;
create policy "members read"   on public.group_members for select to authenticated using (public.is_member(group_id));
create policy "members update" on public.group_members for update to authenticated using (public.is_leader(group_id)) with check (public.is_leader(group_id));
create policy "members delete" on public.group_members for delete to authenticated using (public.is_leader(group_id) or user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['workouts','locations','sessions'] loop
    execute format('drop policy if exists "crew reads" on public.%I', t);
    execute format('drop policy if exists "leader writes" on public.%I', t);
    execute format('create policy "crew reads" on public.%I for select to authenticated using (public.is_member(group_id))', t);
    execute format('drop policy if exists "crew writes" on public.%I', t);
    execute format('create policy "crew writes" on public.%I for all to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id))', t);
  end loop;
end $$;

grant execute on function public.create_group(text), public.join_group(text), public.reset_invite(uuid) to authenticated;

-- Live updates: phones refresh when the leader posts.
do $$
begin
  begin alter publication supabase_realtime add table public.workouts;      exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.sessions;      exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.locations;     exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.group_members; exception when duplicate_object then null; end;
end $$;
