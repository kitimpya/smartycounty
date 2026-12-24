-- Avatars are now dressed-up characters, stored as a 12-letter look code (see shared/wardrobe.js).
alter table public.profiles drop constraint profiles_avatar_check;
alter table public.profiles alter column avatar set default '214031200100';
update public.profiles set avatar = default;
alter table public.profiles add constraint profiles_avatar_check check (avatar ~ '^[0-9a-z]{12}$');
