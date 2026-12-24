-- Donations share the payments table. welcomed_at makes sure the welcome email goes out once.
alter table public.payments add column kind text not null default 'website' check (kind in ('website','donation'));
alter table public.profiles add column welcomed_at timestamptz;
