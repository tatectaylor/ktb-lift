-- 003: callouts. Call a crew member soft or late. Run once in the Supabase SQL Editor.
create table if not exists public.callouts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  from_id uuid not null references auth.users on delete cascade default auth.uid(),
  to_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('soft','late')),
  line text not null default '' check (char_length(line) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists callouts_group_time on public.callouts (group_id, created_at desc);
alter table public.callouts enable row level security;

drop policy if exists "crew reads callouts" on public.callouts;
create policy "crew reads callouts" on public.callouts for select to authenticated
  using (public.is_member(group_id));

drop policy if exists "crew sends callouts" on public.callouts;
create policy "crew sends callouts" on public.callouts for insert to authenticated
  with check (
    from_id = auth.uid()
    and to_id <> auth.uid()
    and public.is_member(group_id)
    and exists (select 1 from public.group_members m where m.group_id = callouts.group_id and m.user_id = callouts.to_id)
  );

drop policy if exists "sender deletes callout" on public.callouts;
create policy "sender deletes callout" on public.callouts for delete to authenticated
  using (from_id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.callouts;
exception when duplicate_object then null; end $$;
