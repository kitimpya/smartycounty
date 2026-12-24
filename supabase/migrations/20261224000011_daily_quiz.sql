-- One quiz a day, the same five questions for everybody. The answers stay in the private schema.
create table private.daily_quizzes (
  day date primary key,
  questions jsonb not null,
  created_at timestamptz not null default now()
);
create table public.daily_plays (
  day date not null,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  county_id smallint not null references public.counties(id),
  position smallint not null default 0 check (position between 0 and 5),
  asked_at timestamptz,
  marks text not null default '' check (marks ~ '^[gr-]{0,5}$'),
  score smallint not null default 0,
  ms integer not null default 0,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (day, profile_id)
);
create index daily_plays_profile_idx on public.daily_plays (profile_id, day desc);
create index daily_plays_board_idx on public.daily_plays (day, score desc, ms) where finished_at is not null;
create index daily_plays_county_idx on public.daily_plays (county_id);
alter table private.daily_quizzes enable row level security;
alter table public.daily_plays enable row level security;
revoke all on private.daily_quizzes, public.daily_plays from anon, authenticated;

-- Questions loaded from a file also get ten seconds unless they say otherwise.
do $$ begin execute replace(pg_get_functiondef('private.import_questions(jsonb)'::regprocedure), ', 15)', ', 10)'); end $$;
