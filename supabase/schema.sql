-- Run once in the Supabase SQL Editor as the project owner.
-- This setup is admin-only. It does not allow public sign-up/submissions.
begin;
create table public.site_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.site_admins enable row level security;
revoke all on public.site_admins from anon, authenticated;
grant select on public.site_admins to authenticated;
create policy "Read own administrator membership" on public.site_admins
  for select to authenticated using (user_id = (select auth.uid()));

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.site_admins where user_id = (select auth.uid())); $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create table public.dubs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  language text not null check (char_length(language) between 1 and 100),
  version text not null default '' check (char_length(version) <= 200),
  broadcaster text not null default '' check (char_length(broadcaster) <= 200),
  credits text not null default '' check (char_length(credits) <= 2000),
  description text not null default '' check (char_length(description) <= 10000),
  lyrics text not null default '' check (char_length(lyrics) <= 100000),
  subtitles text not null default '' check (char_length(subtitles) <= 200000),
  asset_path text unique,
  legacy_url text unique,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_audio_source check (
    (asset_path is not null and legacy_url is null and asset_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(opus|mp3|ogg|wav|m4a|flac)$')
    or (asset_path is null and legacy_url is not null and legacy_url ~ '^https://[^[:space:]]+$')
  )
);
alter table public.dubs enable row level security;
revoke all on public.dubs from anon, authenticated;
grant select on public.dubs to anon, authenticated;
grant insert, update, delete on public.dubs to authenticated;
create policy "Anyone reads published recordings" on public.dubs
  for select to anon, authenticated using (published = true);
create policy "Administrators manage recordings" on public.dubs
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.touch_dub() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;
create trigger touch_dub before update on public.dubs for each row execute function public.touch_dub();

-- Private bucket. Never switch this bucket to public.
-- 25,000,000 bytes maximum per file, not per collection.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dub-audio','dub-audio',false,25000000,array[
  'audio/ogg','audio/opus','application/ogg','audio/mpeg',
  'audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/flac','audio/x-flac'
]);
create policy "Administrators read stored audio" on storage.objects
  for select to authenticated using (bucket_id = 'dub-audio' and (select public.is_admin()));
create policy "Administrators upload stored audio" on storage.objects
  for insert to authenticated with check (bucket_id = 'dub-audio' and (select public.is_admin()));
create policy "Administrators update stored audio" on storage.objects
  for update to authenticated using (bucket_id = 'dub-audio' and (select public.is_admin()))
  with check (bucket_id = 'dub-audio' and (select public.is_admin()));
create policy "Administrators delete stored audio" on storage.objects
  for delete to authenticated using (bucket_id = 'dub-audio' and (select public.is_admin()));
commit;

-- NEXT: manually create your account in Authentication > Users, copy its UUID,
-- and execute the following separately after replacing the sample:
-- insert into public.site_admins(user_id) values ('YOUR-REAL-AUTH-USER-UUID');
-- Never grant users permission to insert or update site_admins.
