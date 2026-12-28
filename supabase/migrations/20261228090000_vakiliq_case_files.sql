-- VakilIQ case files: a lawyer keeps papers under each case (a desk entry of the kind 'matters').
-- Only the owner can open them. A file is stored as <person>/<case>/<random id>.<type>; its real name is in the table.
create table private.case_settings (
  id boolean primary key default true check (id),
  is_on boolean not null default true,
  person_mb int not null default 100, -- files each person can keep
  total_mb int not null default 300,  -- files of everyone together. The free plan holds 1 GB, and trainings can take 700 MB of it
  person_files int not null default 1000
);
insert into private.case_settings default values;
alter table private.case_settings enable row level security;
revoke all on private.case_settings from public, anon, authenticated;

create table public.case_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  matter uuid not null references public.desk_items (id), -- a case cannot be deleted while it still holds files
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  bytes bigint not null check (bytes >= 0),
  made timestamptz not null default now()
);
create index case_files_owner on public.case_files (user_id, made);
create index case_files_matter on public.case_files (matter);
alter table public.case_files enable row level security;
revoke all on public.case_files from public, anon, authenticated;
grant select on public.case_files to authenticated;
create policy "Read own case files" on public.case_files for select to authenticated using ((select auth.uid()) = user_id and not (select private.suspended()));

create function private.case_used(who uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o where o.bucket_id = 'casefiles' and (who is null or o.name like who::text || '/%')
$$;
-- may this person put a file at this place? The case must be theirs, and there must be room
create function private.case_may_upload(the_path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); s private.case_settings;
begin
  if me is null or the_path !~ ('^' || me::text || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{2,5}$') then return false; end if;
  select * into s from private.case_settings;
  return s.is_on and private.open_now() and not private.suspended()
    and exists (select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null)
    and exists (select 1 from public.desk_items d where d.id::text = split_part(the_path, '/', 2) and d.user_id = me and d.kind = 'matters')
    and (select count(*) from storage.objects o where o.bucket_id = 'casefiles' and o.name like me::text || '/%') < s.person_files
    and private.case_used(me) < s.person_mb * 1048576::bigint and private.case_used(null) < s.total_mb * 1048576::bigint;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('casefiles', 'casefiles', false, 26214400,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
create policy "Add own case files" on storage.objects for insert to authenticated with check (bucket_id = 'casefiles' and private.case_may_upload(name));
create policy "Read own case files" on storage.objects for select to authenticated using (bucket_id = 'casefiles' and (storage.foldername(name))[1] = (select auth.uid())::text and not (select private.suspended()));
create policy "Delete own case files" on storage.objects for delete to authenticated using (bucket_id = 'casefiles' and (storage.foldername(name))[1] = (select auth.uid())::text and not (select private.suspended()));

-- after the upload: puts the file in the case's list. The size is read from the store, not from the page
create function public.case_file_save(the_matter uuid, the_path text, the_name text) returns public.case_files language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n bigint; r public.case_files;
begin
  if me is null or private.suspended() then raise exception 'Not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from public.desk_items d where d.id = the_matter and d.user_id = me and d.kind = 'matters') then raise exception 'That case was not found' using errcode = 'P0002'; end if;
  select (o.metadata ->> 'size')::bigint into n from storage.objects o where o.bucket_id = 'casefiles' and o.name = the_path and o.name like me::text || '/' || the_matter::text || '/%';
  if n is null then raise exception 'The file did not arrive. Try again' using errcode = 'P0001'; end if;
  insert into public.case_files (user_id, matter, name, path, bytes) values (me, the_matter, left(coalesce(nullif(btrim(the_name), ''), 'File'), 200), the_path, n) returning * into r;
  return r;
end $$;
-- called after the file itself is deleted from the store. Refuses while the file is still there, so nothing is left behind unseen
create function public.case_file_forget(the_ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from public.case_files f join storage.objects o on o.bucket_id = 'casefiles' and o.name = f.path where f.id = any (the_ids) and f.user_id = auth.uid()) then raise exception 'The file could not be deleted. Try again' using errcode = 'P0001'; end if;
  delete from public.case_files where id = any (the_ids) and user_id = auth.uid();
end $$;
-- room used, and files that reached the store but not a list (the page was closed half way)
create function public.case_room(all_ages boolean default false) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); s private.case_settings;
begin
  if me is null or private.suspended() then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into s from private.case_settings;
  return json_build_object('on', s.is_on, 'used', private.case_used(me), 'room', s.person_mb * 1048576::bigint, 'full', private.case_used(null) >= s.total_mb * 1048576::bigint,
    'lost', (select coalesce(json_agg(o.name), '[]') from storage.objects o where o.bucket_id = 'casefiles' and o.name like me::text || '/%' and (all_ages or o.created_at < now() - interval '3 hours') and not exists (select 1 from public.case_files f where f.path = o.name)));
end $$;

-- a saved note can be moved to a case, so its owner may change an entry
grant update (data) on public.desk_items to authenticated;
create policy "Change own entries" on public.desk_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "No changes after the trial" on public.desk_items as restrictive for update to authenticated using ((select private.open_now()));

-- the page deletes a person's files first. Without this check they would stay behind with no owner
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'training' and o.name like auth.uid()::text || '/%') then raise exception 'Your training recordings could not be deleted. Try again' using errcode = 'P0001'; end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'casefiles' and o.name like auth.uid()::text || '/%') then raise exception 'Your case files could not be deleted. Try again' using errcode = 'P0001'; end if;
  delete from public.case_files where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function private.case_used(uuid), private.case_may_upload(text), public.case_file_save(uuid, text, text), public.case_file_forget(uuid[]), public.case_room(boolean) from public, anon, authenticated;
grant execute on function private.case_may_upload(text) to authenticated;
grant execute on function public.case_file_save(uuid, text, text), public.case_file_forget(uuid[]), public.case_room(boolean) to authenticated;
