-- Silly questions and riddles.
insert into public.categories (id, name, slug, description, sort) values ('funny', 'Just for Laughs', 'just-for-laughs', 'Silly questions, riddles and strange but true facts.', 12) on conflict (id) do nothing;
insert into public.county_category_statistics (county_id, category_id) select id, 'funny' from public.counties on conflict do nothing;
