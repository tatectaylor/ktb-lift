-- Lets every group member add, edit and schedule workouts, lifts and locations.
-- Paste into Supabase > SQL Editor > New query and press Run.
do $$
declare t text;
begin
  foreach t in array array['workouts','locations','sessions'] loop
    execute format('drop policy if exists "leader writes" on public.%I', t);
    execute format('drop policy if exists "crew writes" on public.%I', t);
    execute format('create policy "crew writes" on public.%I for all to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id))', t);
  end loop;
end $$;
