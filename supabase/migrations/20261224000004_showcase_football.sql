-- Animals, role badges and trophies on profiles, plus the Football category.
alter table public.profiles
  add column avatar text not null default 'lion' check (avatar ~ '^[a-z-]{2,30}$'),
  add column role_badge text check (role_badge ~ '^[a-z-]{2,30}$'),
  add column showcase text[] not null default '{}' check (cardinality(showcase) <= 3);

insert into public.categories (id, name, slug, description, sort) values
  ('football', 'Football', 'football', 'Kenyan, African and European football.', 6)
  on conflict (id) do nothing;
insert into public.county_category_statistics (county_id, category_id)
  select id, 'football' from public.counties on conflict do nothing;
