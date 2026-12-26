-- VakilIQ training: a lawyer records lessons and gives them to his own students.
-- Nobody reads these tables directly. Every read and change goes through the functions below, which check who is asking.
create table private.training_settings (
  id boolean primary key default true check (id),
  is_on boolean not null default true,
  host_mb int not null default 200,     -- files each teacher can keep
  total_mb int not null default 700,    -- files of all teachers together. The free plan holds 1 GB
  month_mb int not null default 3500    -- files played or opened in a month. The free plan sends 5 GB
);
insert into private.training_settings default values;

create function private.training_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '' order by i) from (select extensions.gen_random_bytes(10) as b) x, generate_series(0, 9) i
$$;

create table private.trainings (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  about text not null default '' check (char_length(about) <= 1500),
  code text not null unique default private.training_code(),
  is_open boolean not null default true,
  made timestamptz not null default now()
);
create index trainings_host on private.trainings (host);
create table private.training_lessons (
  id uuid primary key default gen_random_uuid(),
  training uuid not null references private.trainings (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 140),
  notes text not null default '' check (char_length(notes) <= 4000),
  kind text not null check (kind in ('video', 'audio', 'pdf', 'youtube')),
  store text not null default 'supabase', -- where the file is kept, so files can move to another store later
  path text unique,
  link text check (link ~ '^[A-Za-z0-9_-]{11}$'),
  bytes bigint not null default 0,
  secs int not null default 0 check (secs between 0 and 86400),
  made timestamptz not null default now(),
  check ((kind = 'youtube') = (link is not null) and (kind = 'youtube') = (path is null))
);
create index training_lessons_of on private.training_lessons (training, made);
create table private.training_students (
  training uuid not null references private.trainings (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  removed boolean not null default false,
  joined timestamptz not null default now(),
  primary key (training, student)
);
create index training_students_who on private.training_students (student);
create table private.training_opens (
  id bigint generated always as identity primary key,
  lesson uuid references private.training_lessons (id) on delete set null,
  who uuid references auth.users (id) on delete set null,
  bytes bigint not null default 0,
  at timestamptz not null default now()
);
create index training_opens_lesson on private.training_opens (lesson, who, at);
create index training_opens_who on private.training_opens (who);
create index training_opens_at on private.training_opens (at);
alter table private.training_settings enable row level security;
alter table private.trainings enable row level security;
alter table private.training_lessons enable row level security;
alter table private.training_students enable row level security;
alter table private.training_opens enable row level security;
revoke all on private.training_settings, private.trainings, private.training_lessons, private.training_students, private.training_opens from public, anon, authenticated;

-- who is asking. Stops anyone who is signed out, unconfirmed or suspended
create function private.training_me() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'Not signed in' using errcode = '42501'; end if;
  return auth.uid();
end $$;
create function private.training_used(who uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o where o.bucket_id = 'training' and (who is null or o.name like who::text || '/%')
$$;
create function private.training_name(who uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(left(btrim(u.raw_user_meta_data ->> 'name'), 100), ''), 'No name given') from auth.users u where u.id = who
$$;
-- is there room for another file from this person?
create function private.training_may_upload() returns boolean language plpgsql stable security definer set search_path = '' as $$
declare s private.training_settings;
begin
  select * into s from private.training_settings;
  return s.is_on and exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now()))
    and exists (select 1 from private.trainings t where t.host = auth.uid())
    and private.training_used(auth.uid()) < s.host_mb * 1048576::bigint and private.training_used(null) < s.total_mb * 1048576::bigint;
end $$;
-- a student can read a file only for six hours after opening its lesson, and only while in the class
create function private.training_may_read(the_path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.training_lessons l join private.trainings t on t.id = l.training join private.training_students s on s.training = t.id and s.student = auth.uid() and not s.removed
    join auth.users h on h.id = t.host and (h.banned_until is null or h.banned_until <= now())
    where l.path = the_path and not private.suspended() and exists (select 1 from private.training_opens o where o.lesson = l.id and o.who = auth.uid() and o.at > now() - interval '6 hours'))
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('training', 'training', false, 52428800,
  array['video/mp4', 'video/webm', 'audio/mp4', 'audio/webm', 'audio/mpeg', 'audio/x-m4a', 'application/pdf']);
create policy "Teachers add training files" on storage.objects for insert to authenticated
  with check (bucket_id = 'training' and (storage.foldername(name))[1] = (select auth.uid())::text and array_length(storage.foldername(name), 1) = 1 and private.training_may_upload());
create policy "Teachers and their students read training files" on storage.objects for select to authenticated
  using (bucket_id = 'training' and (((storage.foldername(name))[1] = (select auth.uid())::text and not (select private.suspended())) or private.training_may_read(name)));
create policy "Teachers delete their training files" on storage.objects for delete to authenticated
  using (bucket_id = 'training' and (storage.foldername(name))[1] = (select auth.uid())::text and not (select private.suspended()));

create function public.training_save(the_id uuid, the_title text, the_about text, accepting boolean default true) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); r uuid;
begin
  if the_id is null then
    if not (select is_on from private.training_settings) then raise exception 'Training is switched off for now' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(7413, hashtext(me::text));
    if (select count(*) from private.trainings where host = me) >= 20 then raise exception 'You can host up to 20 trainings' using errcode = 'P0001'; end if;
    insert into private.trainings (host, title, about) values (me, btrim(the_title), btrim(coalesce(the_about, ''))) returning id into r;
  else
    update private.trainings set title = btrim(the_title), about = btrim(coalesce(the_about, '')), is_open = coalesce(accepting, true) where id = the_id and host = me returning id into r;
    if r is null then raise exception 'That training was not found' using errcode = 'P0002'; end if;
  end if;
  return r;
end $$;

create function public.training_new_code(the_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); r text;
begin
  update private.trainings set code = private.training_code() where id = the_id and host = me returning code into r;
  if r is null then raise exception 'That training was not found' using errcode = 'P0002'; end if;
  return r;
end $$;

-- the three functions that remove something return the files, so the page can delete those too
create function public.training_remove(the_id uuid) returns text[] language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); f text[];
begin
  if not exists (select 1 from private.trainings where id = the_id and host = me) then raise exception 'That training was not found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(path), '{}') into f from private.training_lessons where training = the_id and path is not null;
  delete from private.trainings where id = the_id and host = me;
  return f;
end $$;
create function public.training_lesson_remove(the_id uuid) returns text[] language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); f text; n int;
begin
  delete from private.training_lessons l using private.trainings t where l.id = the_id and t.id = l.training and t.host = me returning l.path into f;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'That lesson was not found' using errcode = 'P0002'; end if;
  return case when f is null then '{}'::text[] else array[f] end;
end $$;
-- files of this person: all of them, or only those no lesson uses
create function public.training_files(only_unused boolean default true) returns text[] language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.training_me();
begin
  return (select coalesce(array_agg(o.name), '{}') from storage.objects o where o.bucket_id = 'training' and o.name like me::text || '/%'
    and (not only_unused or (o.created_at < now() - interval '3 hours' and not exists (select 1 from private.training_lessons l where l.path = o.name))));
end $$;

create function public.training_lesson_save(the_training uuid, the_id uuid, the_title text, the_notes text, the_kind text default null, the_path text default null, the_link text default null, the_secs int default 0) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); r uuid; n bigint := 0;
begin
  if not exists (select 1 from private.trainings where id = the_training and host = me) then raise exception 'That training was not found' using errcode = 'P0002'; end if;
  if the_id is not null then
    update private.training_lessons set title = btrim(the_title), notes = btrim(coalesce(the_notes, '')) where id = the_id and training = the_training returning id into r;
    if r is null then raise exception 'That lesson was not found' using errcode = 'P0002'; end if;
    return r;
  end if;
  perform pg_advisory_xact_lock(7413, hashtext(me::text));
  if (select count(*) from private.training_lessons where training = the_training) >= 60 then raise exception 'A training can have up to 60 lessons' using errcode = 'P0001'; end if;
  if the_kind <> 'youtube' then
    select (o.metadata ->> 'size')::bigint into n from storage.objects o where o.bucket_id = 'training' and o.name = the_path and o.name like me::text || '/%';
    if n is null then raise exception 'The file did not arrive. Try again' using errcode = 'P0001'; end if;
  end if;
  insert into private.training_lessons (training, title, notes, kind, path, link, bytes, secs)
    values (the_training, btrim(the_title), btrim(coalesce(the_notes, '')), the_kind, case when the_kind <> 'youtube' then the_path end, case when the_kind = 'youtube' then the_link end, n, least(greatest(coalesce(the_secs, 0), 0), 86400)) returning id into r;
  return r;
end $$;

create function public.training_list() returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.training_me(); s private.training_settings;
begin
  select * into s from private.training_settings;
  return json_build_object('on', s.is_on, 'used', private.training_used(me), 'room', s.host_mb * 1048576::bigint, 'full', private.training_used(null) >= s.total_mb * 1048576::bigint,
    'teaching', (select coalesce(json_agg(json_build_object('id', t.id, 'title', t.title, 'lessons', (select count(*) from private.training_lessons l where l.training = t.id),
      'students', (select count(*) from private.training_students x where x.training = t.id and not x.removed)) order by t.made desc), '[]') from private.trainings t where t.host = me),
    'attending', (select coalesce(json_agg(json_build_object('id', t.id, 'title', t.title, 'host', private.training_name(t.host), 'lessons', (select count(*) from private.training_lessons l where l.training = t.id),
      'opened', (select count(distinct o.lesson) from private.training_opens o join private.training_lessons l on l.id = o.lesson where l.training = t.id and o.who = me)) order by x.joined desc), '[]')
      from private.training_students x join private.trainings t on t.id = x.training join auth.users h on h.id = t.host and (h.banned_until is null or h.banned_until <= now()) where x.student = me and not x.removed));
end $$;

create function public.training_get(the_id uuid) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.training_me(); t private.trainings; mine boolean;
begin
  select * into t from private.trainings where id = the_id; mine := t.host = me;
  if t.id is null or not (mine or exists (select 1 from private.training_students x join auth.users h on h.id = t.host and (h.banned_until is null or h.banned_until <= now()) where x.training = t.id and x.student = me and not x.removed)) then
    raise exception 'That training was not found' using errcode = 'P0002'; end if;
  return json_build_object('id', t.id, 'title', t.title, 'about', t.about, 'mine', mine, 'host', private.training_name(t.host), 'code', case when mine then t.code end, 'open', case when mine then t.is_open end,
    'lessons', (select coalesce(json_agg(json_build_object('id', l.id, 'title', l.title, 'notes', l.notes, 'kind', l.kind, 'secs', l.secs, 'bytes', l.bytes, 'made', l.made,
      'opened', exists (select 1 from private.training_opens o where o.lesson = l.id and o.who = me),
      'by', case when mine then (select count(distinct o.who) from private.training_opens o join private.training_students x on x.training = t.id and x.student = o.who and not x.removed where o.lesson = l.id) end) order by l.made), '[]') from private.training_lessons l where l.training = t.id),
    'students', case when mine then (select coalesce(json_agg(json_build_object('id', x.student, 'name', private.training_name(x.student), 'email', u.email, 'joined', x.joined,
      'opened', (select count(distinct o.lesson) from private.training_opens o join private.training_lessons l on l.id = o.lesson where l.training = t.id and o.who = x.student)) order by x.joined), '[]')
      from private.training_students x join auth.users u on u.id = x.student where x.training = t.id and not x.removed) end);
end $$;

-- opening a lesson: notes who opened it, and lets that person read the file for six hours
create function public.training_open(the_id uuid) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); l private.training_lessons; t private.trainings; s private.training_settings;
begin
  select * into l from private.training_lessons where id = the_id; select * into t from private.trainings where id = l.training;
  if t.id is null or not (t.host = me or exists (select 1 from private.training_students x join auth.users h on h.id = t.host and (h.banned_until is null or h.banned_until <= now()) where x.training = t.id and x.student = me and not x.removed)) then
    raise exception 'That lesson was not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from private.training_opens o where o.lesson = l.id and o.who = me and o.at > now() - interval '3 hours') then
    select * into s from private.training_settings;
    if l.bytes > 0 and (select coalesce(sum(o.bytes), 0) from private.training_opens o where o.at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') + l.bytes > s.month_mb * 1048576::bigint then
      raise exception 'Recordings have reached this month’s limit. They open again on the 1st' using errcode = 'P0001'; end if;
    insert into private.training_opens (lesson, who, bytes) values (l.id, me, l.bytes);
  end if;
  return json_build_object('kind', l.kind, 'store', l.store, 'path', l.path, 'link', l.link);
end $$;

create function public.training_peek(the_code text) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.training_me(); t private.trainings;
begin
  select * into t from private.trainings where code = upper(regexp_replace(coalesce(the_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if t.id is null or exists (select 1 from auth.users h where h.id = t.host and h.banned_until > now()) then raise exception 'No training has that code' using errcode = 'P0002'; end if;
  return json_build_object('id', t.id, 'title', t.title, 'about', t.about, 'host', private.training_name(t.host), 'open', t.is_open,
    'in', t.host = me or exists (select 1 from private.training_students x where x.training = t.id and x.student = me and not x.removed));
end $$;
create function public.training_join(the_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me(); t private.trainings;
begin
  select * into t from private.trainings where code = upper(regexp_replace(coalesce(the_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if t.id is null or exists (select 1 from auth.users h where h.id = t.host and h.banned_until > now()) then raise exception 'No training has that code' using errcode = 'P0002'; end if;
  if t.host = me then return t.id; end if;
  if exists (select 1 from private.training_students x where x.training = t.id and x.student = me) then
    if (select x.removed from private.training_students x where x.training = t.id and x.student = me) then raise exception 'The teacher has removed you from this training' using errcode = 'P0001'; end if;
    return t.id;
  end if;
  if not t.is_open then raise exception 'This training is not taking new students' using errcode = 'P0001'; end if;
  if (select count(*) from private.training_students x where x.training = t.id and not x.removed) >= 300 then raise exception 'This training is full' using errcode = 'P0001'; end if;
  insert into private.training_students (training, student) values (t.id, me);
  return t.id;
end $$;
create function public.training_leave(the_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me();
begin delete from private.training_students where training = the_id and student = me and not removed; end $$;
create function public.training_student_remove(the_id uuid, the_student uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.training_me();
begin
  update private.training_students x set removed = true from private.trainings t where t.id = x.training and x.training = the_id and x.student = the_student and t.host = me;
  if not found then raise exception 'That student was not found' using errcode = 'P0002'; end if;
end $$;
create function public.training_totals() returns json language plpgsql stable security definer set search_path = '' as $$
declare s private.training_settings;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into s from private.training_settings;
  return json_build_object('trainings', (select count(*) from private.trainings), 'students', (select count(distinct student) from private.training_students where not removed), 'used', private.training_used(null), 'room', s.total_mb * 1048576::bigint,
    'played', (select coalesce(sum(o.bytes), 0) from private.training_opens o where o.at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'), 'month', s.month_mb * 1048576::bigint);
end $$;

-- the page deletes a person's files first. Without this check they would stay behind with no owner
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'training' and o.name like auth.uid()::text || '/%') then raise exception 'Your training recordings could not be deleted. Try again' using errcode = 'P0001'; end if;
  delete from auth.users where id = auth.uid();
end $$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname like 'training\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f like 'training%' or f like 'public.training%' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
grant execute on function private.training_may_upload(), private.training_may_read(text) to authenticated;
