-- Play first, register later. More social platforms, and a website link paid for through Paystack.
alter table public.social_accounts drop constraint social_accounts_platform_check;
alter table public.social_accounts add constraint social_accounts_platform_check check (platform in ('x','facebook','instagram','tiktok','youtube','linkedin'));
alter table public.social_accounts alter column verification_code set default 'CB-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));

alter table public.profiles
  add column website text check (website ~ '^https://' and length(website) <= 210),
  add column website_paid_at timestamptz;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  reference text not null unique,
  amount integer not null check (amount > 0), -- in cents
  currency text not null default 'KES',
  website text,
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  channel text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payments_profile_idx on public.payments (profile_id);
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
comment on table public.payments is 'Server only. No client policies, on purpose.';
