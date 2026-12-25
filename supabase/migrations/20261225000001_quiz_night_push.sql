-- Quiz night: ranked matches that start inside the hour count double. The multiplier is fixed when the match is made.
alter table public.matches add column multiplier smallint not null default 1 check (multiplier in (1, 2));
alter table public.scoring_events drop constraint scoring_events_points_check, add constraint scoring_events_points_check check (points between 0 and 36);
do $$
declare
  old text := pg_get_functiondef('private.finalize_match(uuid,uuid[],text[])'::regprocedure);
  new text := replace(old, 'r.answer_points + bonus, r.correct, o)', '(r.answer_points + bonus) * m.multiplier, r.correct, o)');
begin
  if new = old then raise exception 'finalize_match has changed'; end if;
  execute new;
end $$;
insert into private.game_config (key, value, description) values
  ('quiz_night', 'true', 'Double points for ranked matches at the same time every day.'),
  ('quiz_night_hour', '20', 'When quiz night starts, in Kenyan time. 20 is 8 pm, 20.5 is 8:30 pm.'),
  ('quiz_night_minutes', '60', 'How long quiz night lasts.')
  on conflict (key) do nothing;

-- Reminders on phones and computers, only for people who switched them on.
create table private.push_subscriptions (
  endpoint text primary key check (length(endpoint) between 20 and 1000),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  evening boolean not null default true,
  county boolean not null default true,
  created_at timestamptz not null default now()
);
create index push_subscriptions_profile_idx on private.push_subscriptions (profile_id);
-- The key pair that proves a reminder comes from this site. The server makes it once.
create table private.push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);
-- One line for each reminder already sent, so a restart never sends it twice.
create table private.push_log (
  kind text not null,
  day date not null,
  sent integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (kind, day)
);
alter table private.push_subscriptions enable row level security;
alter table private.push_keys enable row level security;
alter table private.push_log enable row level security;
revoke all on private.push_subscriptions, private.push_keys, private.push_log from public, anon, authenticated;
