-- Points, streaks and totals are only ever changed by these functions.
-- The game server calls them; the browser cannot.

create or replace function private.config_int(p_key text, p_default integer) returns integer
language sql stable set search_path = '' as
$$ select coalesce((select (value #>> '{}')::integer from private.game_config where key = p_key), p_default) $$;

create or replace function private.bump_streak(p_profile uuid, p_scope text, p_win boolean)
returns table (cur integer, top integer) language sql set search_path = '' as $$
  insert into public.player_streaks as s (profile_id, scope, current, best)
  values (p_profile, p_scope, p_win::int, p_win::int)
  on conflict (profile_id, scope) do update set
    current = case when p_win then s.current + 1 else 0 end,
    best = greatest(s.best, case when p_win then s.current + 1 else 0 end),
    updated_at = now()
  returning current, best;
$$;

-- Adds (or, with p_sign = -1, removes) one scoring event from every running total.
create or replace function private.apply_event(e public.scoring_events, p_sign integer)
returns void language plpgsql set search_path = '' as $$
declare
  w integer := (e.outcome = 'win')::int * p_sign;
  l integer := (e.outcome = 'loss')::int * p_sign;
  d integer := (e.outcome = 'draw')::int * p_sign;
  p integer := e.points * p_sign;
  c integer := e.correct * p_sign;
begin
  insert into public.player_statistics (profile_id) values (e.profile_id) on conflict do nothing;
  insert into public.player_category_statistics (profile_id, category_id) values (e.profile_id, e.category_id) on conflict do nothing;
  update public.player_statistics set points = points + p, matches = matches + p_sign, wins = wins + w,
    losses = losses + l, draws = draws + d, correct = correct + c, last_match_at = greatest(last_match_at, e.created_at)
    where profile_id = e.profile_id;
  update public.player_category_statistics set points = points + p, matches = matches + p_sign, wins = wins + w,
    losses = losses + l, draws = draws + d, correct = correct + c, last_match_at = greatest(last_match_at, e.created_at)
    where profile_id = e.profile_id and category_id = e.category_id;
  update public.county_statistics set points = points + p, matches = matches + p_sign, wins = wins + w,
    losses = losses + l, draws = draws + d, correct = correct + c where county_id = e.county_id;
  update public.county_category_statistics set points = points + p, matches = matches + p_sign, wins = wins + w,
    losses = losses + l, draws = draws + d, correct = correct + c
    where county_id = e.county_id and category_id = e.category_id;
end $$;

-- Works out the result from the stored answers and awards points once.
-- p_abandoned holds the players who left and never came back.
-- Calling it again for the same match changes nothing.
create or replace function private.finalize_match(p_match uuid, p_abandoned uuid[] default '{}', p_flags text[] default '{}')
returns void language plpgsql set search_path = '' as $$
declare
  m public.matches;
  r record;
  ev public.scoring_events;
  top integer;
  tied boolean;
  win uuid;
  o text;
  bonus integer;
  st record;
  cst record;
begin
  select * into m from public.matches where id = p_match for update;
  if not found then raise exception 'match not found'; end if;
  if m.status <> 'active' then return; end if;

  update public.match_players mp set
    correct = s.correct, incorrect = s.incorrect, unanswered = 5 - s.correct - s.incorrect,
    answer_points = s.correct * 3, abandoned = mp.profile_id = any(p_abandoned)
  from (
    select p.profile_id,
      count(*) filter (where a.is_correct)::int as correct,
      count(*) filter (where not a.is_correct and a.selected_index is not null)::int as incorrect
    from public.match_players p
    left join public.match_questions q on q.match_id = p.match_id
    left join public.match_answers a on a.match_question_id = q.id and a.profile_id = p.profile_id
    where p.match_id = p_match group by p.profile_id
  ) s
  where mp.match_id = p_match and mp.profile_id = s.profile_id;

  if cardinality(p_abandoned) > 0 then
    select profile_id into win from public.match_players
      where match_id = p_match and not abandoned limit 1;
    tied := false;
  else
    select max(answer_points), count(*) = 2 and min(answer_points) = max(answer_points)
      into top, tied from public.match_players where match_id = p_match;
    if not tied then
      select profile_id into win from public.match_players where match_id = p_match and answer_points = top;
    end if;
  end if;

  -- Fixed order, so two matches finishing together cannot deadlock.
  for r in select * from public.match_players where match_id = p_match order by county_id, profile_id loop
    o := case when tied then 'draw' when r.profile_id = win then 'win' else 'loss' end;
    bonus := case o when 'win' then 3 when 'draw' then 1 else 0 end;
    update public.match_players set outcome = o, bonus_points = bonus
      where match_id = p_match and profile_id = r.profile_id;

    if m.mode = 'ranked' then
      insert into public.scoring_events (event_key, match_id, profile_id, county_id, category_id, points, correct, outcome)
      values ('match:' || p_match || ':player:' || r.profile_id, p_match, r.profile_id, r.county_id, m.category_id,
              r.answer_points + bonus, r.correct, o)
      on conflict (event_key) do nothing returning * into ev;
      if found then
        perform private.apply_event(ev, 1);
        select * into st from private.bump_streak(r.profile_id, 'overall', o = 'win');
        select * into cst from private.bump_streak(r.profile_id, m.category_id, o = 'win');
        update public.match_players set streak_after = st.cur, best_streak_after = st.top
          where match_id = p_match and profile_id = r.profile_id;
        insert into public.player_achievements (profile_id, achievement_id, match_id)
          select r.profile_id, a.id, p_match from public.achievements a
          where a.is_active and a.threshold <= greatest(st.cur, cst.cur)
          on conflict do nothing;
      end if;
    end if;
  end loop;

  update public.matches set
    status = case when cardinality(p_abandoned) > 0 then 'abandoned' else 'completed' end,
    winner_profile_id = win, flags = p_flags, finalized_at = now()
  where id = p_match;

  if m.mode = 'ranked' and cardinality(p_abandoned) > 0 then
    update public.profiles p set
      queue_blocked_until = now() + make_interval(mins => private.config_int('abandon_block_minutes', 30))
    where p.id = any(p_abandoned) and (
      select count(*) from public.match_players mp join public.matches mm on mm.id = mp.match_id
      where mp.profile_id = p.id and mp.abandoned and mm.mode = 'ranked' and mp.created_at > now() - interval '1 hour'
    ) >= private.config_int('abandon_limit', 3);
  end if;
end $$;

-- Moderation: takes a match's points back and rebuilds both players' streaks.
create or replace function private.void_match(p_match uuid) returns void
language plpgsql set search_path = '' as $$
declare
  ev public.scoring_events;
  pid uuid;
begin
  perform 1 from public.matches where id = p_match and status in ('completed','abandoned') for update;
  if not found then raise exception 'only a finished match can be voided'; end if;
  for ev in select * from public.scoring_events where match_id = p_match and not is_voided order by county_id, profile_id loop
    update public.scoring_events set is_voided = true where id = ev.id;
    perform private.apply_event(ev, -1);
  end loop;
  for pid in select profile_id from public.match_players where match_id = p_match loop
    perform private.rebuild_streaks(pid);
  end loop;
  update public.matches set status = 'voided', reviewed_at = now() where id = p_match;
end $$;

create or replace function private.rebuild_streaks(p_profile uuid) returns void
language sql set search_path = '' as $$
  with ev as (
    select id, category_id, outcome = 'win' as win from public.scoring_events
    where profile_id = p_profile and not is_voided
  ), scoped as (
    select 'overall' as scope, id, win from ev union all select category_id, id, win from ev
  ), grouped as (
    select scope, id, win, count(*) filter (where not win) over (partition by scope order by id) as g from scoped
  ), runs as (
    select scope, g, count(*) filter (where win)::int as n from grouped group by scope, g
  ), final as (
    select scope, max(n) as best, (array_agg(n order by g desc))[1] as cur from runs group by scope
  )
  update public.player_streaks s set
    current = coalesce(f.cur, 0), best = coalesce(f.best, 0), updated_at = now()
  from (select x.scope, f.best, f.cur from public.player_streaks x left join final f using (scope) where x.profile_id = p_profile) f
  where s.profile_id = p_profile and s.scope = f.scope;
$$;

-- Used by the seed script, the admin import and single-question edits.
-- Each item: {category,type,text,options[4],correct,explanation,difficulty,seconds,source,status}
-- "correct" is the index of the right option. Existing questions (same category and text) are left alone.
create or replace function private.import_questions(p_items jsonb) returns integer
language plpgsql set search_path = '' as $$
declare
  i jsonb;
  opts text[];
  qid uuid;
  n integer := 0;
begin
  for i in select * from jsonb_array_elements(p_items) loop
    select array_agg(trim(value)) into opts from jsonb_array_elements_text(i -> 'options');
    if coalesce(array_length(opts, 1), 0) <> 4 or (select count(distinct lower(o)) from unnest(opts) o) <> 4 then
      raise exception 'Question "%" needs four different options', i ->> 'text';
    end if;
    insert into public.questions (category_id, type, text, difficulty, time_limit_seconds, source, verification_status, fingerprint)
    values (i ->> 'category', coalesce(i ->> 'type', 'choice'), trim(i ->> 'text'), i ->> 'difficulty',
      coalesce((i ->> 'seconds')::smallint, 15), nullif(i ->> 'source', ''), coalesce(i ->> 'status', 'pending'),
      md5((i ->> 'category') || '|' || lower(trim(i ->> 'text'))))
    on conflict (fingerprint) do nothing returning id into qid;
    if qid is not null then
      insert into private.question_answers (question_id, options, correct_index, explanation)
      values (qid, opts, (i ->> 'correct')::smallint, coalesce(i ->> 'explanation', ''));
      n := n + 1;
    end if;
    qid := null;
  end loop;
  return n;
end $$;

create or replace function private.snapshot_county_ranks() returns void
language sql set search_path = '' as $$
  insert into public.county_rank_history (day, scope, county_id, rank)
  select (now() at time zone 'Africa/Nairobi')::date, scope, county_id, rnk from (
    select 'overall' as scope, county_id, rank() over (order by points desc) as rnk from public.county_statistics
    union all
    select category_id, county_id, rank() over (partition by category_id order by points desc) from public.county_category_statistics
  ) r
  on conflict do nothing;
  delete from public.county_rank_history where day < current_date - 60;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema private revoke all on functions from public;
