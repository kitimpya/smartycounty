-- Sports, History, Flags, Country Shapes and Capitals.
insert into public.categories (id, name, slug, description, sort) values
  ('sports', 'Sports', 'sports', 'Athletics, rugby, cricket, basketball, tennis and more.', 7),
  ('history', 'History', 'history', 'Kenyan, African and world history.', 8),
  ('flags', 'Flags', 'flags', 'Name the country from its flag.', 9),
  ('shapes', 'Country Shapes', 'country-shapes', 'Name the country from its outline.', 10),
  ('capitals', 'Capitals', 'capitals', 'Capital cities of the world.', 11)
  on conflict (id) do nothing;
insert into public.county_category_statistics (county_id, category_id)
  select c.id, k.id from public.counties c cross join (values ('sports'), ('history'), ('flags'), ('shapes'), ('capitals')) as k(id) on conflict do nothing;
