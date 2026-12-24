-- Ten seconds for each question that is not maths, and the faster player wins when points are level.
alter table public.questions alter column time_limit_seconds set default 10;
update public.questions set time_limit_seconds = 10 where time_limit_seconds = 15;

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
    elsif top > 0 then
      -- Level on points: whoever used less time in total wins. An unanswered question uses all of its time.
      with used as (
        select p.profile_id, sum(coalesce(a.response_ms, q.time_limit_ms)) as ms
        from public.match_players p
        join public.match_questions q on q.match_id = p.match_id
        left join public.match_answers a on a.match_question_id = q.id and a.profile_id = p.profile_id
        where p.match_id = p_match group by p.profile_id)
      select u.profile_id into win from used u where u.ms < (select max(ms) from used);
      tied := win is null;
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
