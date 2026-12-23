-- Row Level Security. The game server connects as the database owner.
-- Browsers only ever hold the publishable key, so these rules are what they can do:
-- read public reference data and totals, and nothing else. No client can write.
do $$ declare t record; begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public','private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
    execute format('revoke all on %I.%I from anon, authenticated', t.schemaname, t.tablename);
  end loop;
end $$;

grant select on public.counties, public.categories, public.achievements,
  public.county_statistics, public.county_category_statistics, public.county_rank_history to anon, authenticated;
create policy "Anyone can read counties" on public.counties for select to anon, authenticated using (true);
create policy "Anyone can read categories" on public.categories for select to anon, authenticated using (true);
create policy "Anyone can read achievements" on public.achievements for select to anon, authenticated using (true);
create policy "Anyone can read county totals" on public.county_statistics for select to anon, authenticated using (true);
create policy "Anyone can read county category totals" on public.county_category_statistics for select to anon, authenticated using (true);
create policy "Anyone can read county rank history" on public.county_rank_history for select to anon, authenticated using (true);

-- Signed-in players can also read their own rows directly.
grant select on public.profiles, public.social_accounts, public.player_statistics,
  public.player_category_statistics, public.player_streaks, public.player_achievements to authenticated;
create policy "Players read their own profile" on public.profiles for select to authenticated
  using (auth_user_id = (select auth.uid()));
create policy "Players read their own social accounts" on public.social_accounts for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = (select auth.uid())));
create policy "Players read their own statistics" on public.player_statistics for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = (select auth.uid())));
create policy "Players read their own category statistics" on public.player_category_statistics for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = (select auth.uid())));
create policy "Players read their own streaks" on public.player_streaks for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = (select auth.uid())));
create policy "Players read their own achievements" on public.player_achievements for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = (select auth.uid())));

comment on table public.match_questions is 'Holds correct answers. No client policies, on purpose.';
comment on table public.questions is 'Server only. No client policies, on purpose.';
