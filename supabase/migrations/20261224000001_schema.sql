-- SmartyCounty schema. Anything that could reveal an answer or a private detail
-- lives in "private", which the Supabase Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.counties (
  id smallint primary key check (id between 1 and 47),
  code char(3) not null unique,
  name text not null unique,
  slug text not null unique
);

create table public.categories (
  id text primary key,
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  sort smallint not null,
  is_active boolean not null default true
);

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  username text not null check (username ~ '^[A-Za-z0-9._-]{2,40}$'),
  county_id smallint not null references public.counties(id),
  county_changed_at timestamptz,
  show_social boolean not null default false,
  allow_indexing boolean not null default false,
  status text not null default 'active' check (status in ('active','suspended','banned','deleted')),
  status_reason text,
  queue_blocked_until timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));
create index profiles_county_idx on public.profiles (county_id);

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('x','facebook','instagram','tiktok','linkedin')),
  handle text not null,
  url text not null,
  is_verified boolean not null default false,
  verified_at timestamptz,
  verification_code text not null default 'SC-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  verification_requested_at timestamptz,
  created_at timestamptz not null default now(),
  unique (profile_id, platform)
);
-- Many people may paste the same URL, but only one can ever be verified for it.
create unique index social_accounts_verified_key on public.social_accounts (platform, lower(handle)) where is_verified;
create index social_accounts_pending_idx on public.social_accounts (verification_requested_at)
  where verification_requested_at is not null and not is_verified;

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  category_id text not null references public.categories(id),
  type text not null default 'choice',
  text text not null check (length(text) between 3 and 500),
  payload jsonb,
  difficulty text not null check (difficulty in ('easy','medium','hard','expert')),
  time_limit_seconds smallint not null default 15 check (time_limit_seconds between 5 and 60),
  source text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  is_active boolean not null default true,
  fingerprint text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index questions_pick_idx on public.questions (category_id, difficulty) where is_active;
create index questions_verified_by_idx on public.questions (verified_by);

create table private.question_answers (
  question_id uuid primary key references public.questions(id) on delete cascade,
  options text[] not null check (array_length(options, 1) = 4),
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null default ''
);

create table public.matchmaking_queue (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  county_id smallint not null references public.counties(id),
  category_id text not null references public.categories(id),
  difficulty text not null check (difficulty in ('standard','advanced')),
  joined_at timestamptz not null default now()
);
create index matchmaking_queue_county_idx on public.matchmaking_queue (county_id);
create index matchmaking_queue_category_idx on public.matchmaking_queue (category_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  category_id text not null references public.categories(id),
  difficulty text not null check (difficulty in ('standard','advanced')),
  mode text not null check (mode in ('ranked','friend','rematch')),
  status text not null default 'active' check (status in ('active','completed','abandoned','cancelled','voided')),
  winner_profile_id uuid references public.profiles(id) on delete set null,
  flags text[] not null default '{}',
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finalized_at timestamptz
);
create index matches_created_idx on public.matches (created_at desc);
create index matches_flagged_idx on public.matches (created_at desc) where flags <> '{}' and reviewed_at is null;
create index matches_winner_idx on public.matches (winner_profile_id);
create index matches_category_idx on public.matches (category_id);

create table public.match_players (
  match_id uuid not null references public.matches(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  seat smallint not null check (seat in (0,1)),
  county_id smallint not null references public.counties(id),
  answer_points smallint not null default 0 check (answer_points between 0 and 15),
  bonus_points smallint not null default 0 check (bonus_points in (0,1,3)),
  correct smallint not null default 0,
  incorrect smallint not null default 0,
  unanswered smallint not null default 0,
  outcome text check (outcome in ('win','loss','draw')),
  abandoned boolean not null default false,
  streak_after integer,
  best_streak_after integer,
  created_at timestamptz not null default now(),
  primary key (match_id, profile_id),
  unique (match_id, seat)
);
create index match_players_profile_idx on public.match_players (profile_id, created_at desc);
create index match_players_county_idx on public.match_players (county_id);

-- A frozen copy of what was asked, so later edits never change a past match.
create table public.match_questions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  position smallint not null check (position between 0 and 4),
  question_id uuid references public.questions(id) on delete set null,
  fingerprint text not null,
  type text not null,
  text text not null,
  payload jsonb,
  options text[] not null check (array_length(options, 1) = 4),
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null default '',
  time_limit_ms integer not null,
  unique (match_id, position)
);
create index match_questions_question_idx on public.match_questions (question_id);

create table public.match_answers (
  match_question_id uuid not null references public.match_questions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  selected_index smallint check (selected_index between 0 and 3),
  is_correct boolean not null,
  response_ms integer,
  created_at timestamptz not null default now(),
  primary key (match_question_id, profile_id)
);
create index match_answers_profile_idx on public.match_answers (profile_id);

create table public.scoring_events (
  id bigint generated always as identity primary key,
  event_key text not null unique,
  match_id uuid not null references public.matches(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  county_id smallint not null references public.counties(id),
  category_id text not null references public.categories(id),
  points smallint not null check (points between 0 and 18),
  correct smallint not null,
  outcome text not null check (outcome in ('win','loss','draw')),
  is_voided boolean not null default false,
  created_at timestamptz not null default now()
);
create index scoring_events_time_idx on public.scoring_events (created_at, category_id) where not is_voided;
create index scoring_events_profile_idx on public.scoring_events (profile_id, id);
create index scoring_events_match_idx on public.scoring_events (match_id);
create index scoring_events_county_idx on public.scoring_events (county_id);
create index scoring_events_category_idx on public.scoring_events (category_id);

create table public.player_statistics (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  points integer not null default 0 check (points >= 0),
  matches integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  correct integer not null default 0,
  last_match_at timestamptz
);
create index player_statistics_points_idx on public.player_statistics (points desc);

create table public.player_category_statistics (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  category_id text not null references public.categories(id),
  points integer not null default 0 check (points >= 0),
  matches integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  correct integer not null default 0,
  last_match_at timestamptz,
  primary key (profile_id, category_id)
);
create index player_category_points_idx on public.player_category_statistics (category_id, points desc);

create table public.county_statistics (
  county_id smallint primary key references public.counties(id),
  points bigint not null default 0 check (points >= 0),
  matches integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  correct integer not null default 0
);

create table public.county_category_statistics (
  county_id smallint not null references public.counties(id),
  category_id text not null references public.categories(id),
  points bigint not null default 0 check (points >= 0),
  matches integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  correct integer not null default 0,
  primary key (county_id, category_id)
);
create index county_category_points_idx on public.county_category_statistics (category_id, points desc);

-- Yesterday's positions, used for the rank movement arrows.
create table public.county_rank_history (
  day date not null,
  scope text not null,
  county_id smallint not null references public.counties(id),
  rank smallint not null,
  primary key (day, scope, county_id)
);
create index county_rank_history_county_idx on public.county_rank_history (county_id);

create table public.player_streaks (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null,
  current integer not null default 0 check (current >= 0),
  best integer not null default 0 check (best >= current),
  updated_at timestamptz not null default now(),
  primary key (profile_id, scope)
);
create index player_streaks_current_idx on public.player_streaks (scope, current desc);
create index player_streaks_best_idx on public.player_streaks (scope, best desc);

create table public.achievements (
  id text primary key,
  name text not null,
  description text not null,
  threshold integer not null unique check (threshold > 0),
  is_active boolean not null default true
);

create table public.player_achievements (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  match_id uuid references public.matches(id) on delete set null,
  earned_at timestamptz not null default now(),
  primary key (profile_id, achievement_id)
);
create index player_achievements_achievement_idx on public.player_achievements (achievement_id);
create index player_achievements_match_idx on public.player_achievements (match_id);

create table public.friend_challenges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  opponent_id uuid references public.profiles(id) on delete set null,
  category_id text not null references public.categories(id),
  difficulty text not null check (difficulty in ('standard','advanced')),
  status text not null default 'open' check (status in ('open','played','expired')),
  match_id uuid references public.matches(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index friend_challenges_creator_idx on public.friend_challenges (creator_id);
create index friend_challenges_opponent_idx on public.friend_challenges (opponent_id);
create index friend_challenges_category_idx on public.friend_challenges (category_id);
create index friend_challenges_match_idx on public.friend_challenges (match_id);

create table public.player_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  reason text not null,
  details text not null default '' check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (reporter_id <> reported_id)
);
create unique index player_reports_once_idx on public.player_reports (reporter_id, reported_id) where status = 'open';
create index player_reports_reported_idx on public.player_reports (reported_id);
create index player_reports_match_idx on public.player_reports (match_id);

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  match_question_id uuid not null references public.match_questions(id) on delete cascade,
  reason text not null,
  details text not null default '' check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, match_question_id)
);
create index question_reports_mq_idx on public.question_reports (match_question_id);

create table public.account_appeals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open','accepted','declined')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index account_appeals_open_idx on public.account_appeals (profile_id) where status = 'open';
create index account_appeals_profile_idx on public.account_appeals (profile_id);

create table public.active_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  ip_hash text not null,
  device_hash text not null,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz
);
create index active_sessions_profile_idx on public.active_sessions (profile_id, connected_at desc);
create index active_sessions_device_idx on public.active_sessions (ip_hash, device_hash);

create table public.shareable_results (
  slug text primary key,
  kind text not null check (kind in ('match','streak','category-streak','national-rank','county-rank','stats','category-rank')),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create unique index shareable_results_match_idx on public.shareable_results (match_id, profile_id) where kind = 'match';
create index shareable_results_profile_idx on public.shareable_results (profile_id);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null,
  action text not null,
  target text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index admin_audit_logs_time_idx on public.admin_audit_logs (created_at desc);

create table private.admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table private.game_config (
  key text primary key,
  value jsonb not null,
  description text not null default ''
);

insert into public.counties (id, code, name, slug)
select n, lpad(n::text, 3, '0'), name, trim(both '-' from regexp_replace(lower(replace(name, '''', '')), '[^a-z]+', '-', 'g'))
from unnest(array['Mombasa','Kwale','Kilifi','Tana River','Lamu','Taita Taveta','Garissa','Wajir','Mandera','Marsabit','Isiolo','Meru','Tharaka Nithi','Embu','Kitui','Machakos','Makueni','Nyandarua','Nyeri','Kirinyaga','Murang''a','Kiambu','Turkana','West Pokot','Samburu','Trans Nzoia','Uasin Gishu','Elgeyo Marakwet','Nandi','Baringo','Laikipia','Nakuru','Narok','Kajiado','Kericho','Bomet','Kakamega','Vihiga','Bungoma','Busia','Siaya','Kisumu','Homa Bay','Migori','Kisii','Nyamira','Nairobi'])
  with ordinality as t(name, n);

insert into public.categories (id, name, slug, description, sort) values
  ('general','General Knowledge','general-knowledge','Trivia, Kenyan facts, history, sport and English words.',1),
  ('math','Mathematics','mathematics','Mental maths, algebra, sequences and Sudoku.',2),
  ('technology','Technology','technology','Computers, the internet, coding and inventions.',3),
  ('science','Science','science','Biology, chemistry, physics and space.',4),
  ('geography','Geography','geography','Countries, capitals, counties, rivers and mountains.',5);

insert into public.county_statistics (county_id) select id from public.counties;
insert into public.county_category_statistics (county_id, category_id)
  select c.id, k.id from public.counties c cross join public.categories k;

insert into public.achievements (id, threshold, name, description) values
  ('warming-up',3,'Warming Up','Won 3 ranked matches in a row.'),
  ('on-fire',5,'On Fire','Won 5 ranked matches in a row.'),
  ('brain-warrior',10,'Brain Warrior','Won 10 ranked matches in a row.'),
  ('unstoppable',15,'Unstoppable','Won 15 ranked matches in a row.'),
  ('county-genius',25,'County Genius','Won 25 ranked matches in a row.'),
  ('county-legend',50,'County Legend','Won 50 ranked matches in a row.'),
  ('national-legend',100,'National Legend','Won 100 ranked matches in a row.'),
  ('immortal',250,'Immortal','Won 250 ranked matches in a row.'),
  ('brain-goat',500,'Brain GOAT','Won 500 ranked matches in a row.');

insert into private.game_config (key, value, description) values
  ('daily_ranked_limit','50','Most ranked matches one player can start per day (Nairobi time).'),
  ('same_pair_daily_limit','3','Most ranked matches the same two players can play per day.'),
  ('county_change_days','30','Days a player must wait between county changes once they have played a ranked match.'),
  ('abandon_limit','3','Ranked matches a player may abandon in an hour before a pause.'),
  ('abandon_block_minutes','30','How long that pause lasts.'),
  ('use_pending_questions','true','Whether questions a person has not reviewed yet may appear in matches.'),
  ('repeat_window_days','14','Days before a player may see the same question again.'),
  ('matchmaking_open','true','Turn off to pause new matches during maintenance.');
