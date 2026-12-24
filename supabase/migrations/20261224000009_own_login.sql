-- Email login handled by our own server, so no Supabase Auth setting is needed. Codes and session keys are kept only as fingerprints.
create table private.accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);
create table private.login_codes (
  email text primary key,
  code_hash text not null,
  tries smallint not null default 0,
  expires_at timestamptz not null
);
create table private.login_sessions (
  token_hash text primary key,
  account_id uuid not null references private.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index login_sessions_account_idx on private.login_sessions (account_id);
alter table private.accounts enable row level security;
alter table private.login_codes enable row level security;
alter table private.login_sessions enable row level security;
revoke all on private.accounts, private.login_codes, private.login_sessions from anon, authenticated;

-- Profiles and admins now belong to these accounts, not to Supabase Auth users.
alter table public.profiles drop constraint profiles_auth_user_id_fkey;
alter table private.admins drop constraint admins_auth_user_id_fkey;
