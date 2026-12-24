-- Guests play with a key made by their own browser, so no Supabase setting has to be on. Only a scrambled copy of the key is kept.
create table private.guest_keys (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
-- A guest who asked to log in with an email. The profile joins that email once its owner proves it is theirs.
create table private.email_claims (
  email text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '1 hour'
);
create index email_claims_profile_idx on private.email_claims (profile_id);

alter table public.profiles add column banner text not null default 'forest' check (banner ~ '^[a-z]{3,20}$');

-- A private list. Nobody can see who added them, and nothing counts it.
create table public.friends (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, friend_id),
  check (profile_id <> friend_id)
);
create index friends_friend_idx on public.friends (friend_id);
comment on table public.friends is 'Read and written by the server only. No client policies, on purpose.';

alter table private.guest_keys enable row level security;
alter table private.email_claims enable row level security;
alter table public.friends enable row level security;
revoke all on private.guest_keys, private.email_claims, public.friends from anon, authenticated;
