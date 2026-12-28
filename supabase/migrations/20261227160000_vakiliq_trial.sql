-- Free trial, then paid periods of 30 days. Admins are never locked out.
-- After the trial a person can still sign in, read, download and delete their own desk entries, and delete the account.
create table private.plan (
  id boolean primary key default true check (id),
  trial_days int not null default 30 check (trial_days between 0 and 365),
  trial_ai int not null default 5 check (trial_ai between 0 and 500),
  trial_from timestamptz not null default now() -- accounts made before this get their full trial from this moment
);
insert into private.plan default values;
create table private.paid_months (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  starts timestamptz not null,
  ends timestamptz not null check (ends > starts),
  ref text not null default '' check (length(ref) <= 100), -- the Razorpay payment id
  at timestamptz not null default now()
);
create index paid_months_user on private.paid_months (user_id, ends);
create unique index paid_months_ref on private.paid_months (ref) where ref <> '';
alter table private.plan enable row level security;
alter table private.paid_months enable row level security;
revoke all on private.plan, private.paid_months from public, anon, authenticated;

-- What this person has now: admin, paid, trial or ended. since and ai belong to the current period.
create function private.access(who uuid) returns table (state text, since timestamptz, until timestamptz, ai int)
language plpgsql stable security definer set search_path = '' as $$
declare p private.plan; m private.paid_months; t0 timestamptz; t1 timestamptz; lim int;
begin
  select s.person_month into lim from private.ai_settings s;
  if exists (select 1 from private.admins a where a.user_id = who) then return query select 'admin', private.india_month(), null::timestamptz, lim; return; end if;
  select * into m from private.paid_months x where x.user_id = who and x.starts <= now() and x.ends > now() order by x.starts limit 1;
  if found then return query select 'paid', m.starts, (select max(x.ends) from private.paid_months x where x.user_id = who), lim; return; end if;
  select * into p from private.plan;
  select greatest(u.created_at, p.trial_from) into t0 from auth.users u where u.id = who;
  t1 := t0 + make_interval(days => p.trial_days);
  return query select case when t1 > now() then 'trial' else 'ended' end, t0, greatest(t1, (select max(x.ends) from private.paid_months x where x.user_id = who)), p.trial_ai;
end $$;
create function private.open_now() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select a.state <> 'ended' from private.access(auth.uid()) a), false)
$$;
revoke all on function private.access(uuid), private.open_now() from public, anon, authenticated;
grant execute on function private.open_now() to authenticated;

create function public.my_access() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('state', a.state, 'until', a.until, 'now', now()) from private.access(auth.uid()) a);
end $$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- The lock itself
create or replace function public.library_key() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() or not exists (select 1 from auth.users u where u.id = auth.uid()) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not private.open_now() then raise exception 'ended' using errcode = 'P0001'; end if;
  return (select k.key from private.library_key k);
end $$;
create policy "No new entries after the trial" on public.desk_items as restrictive for insert to authenticated with check ((select private.open_now()));
create policy "No new training files after the trial" on storage.objects as restrictive for insert to authenticated with check (bucket_id <> 'training' or (select private.open_now()));

create or replace function public.ai_start(who uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare s private.ai_settings; a record; mine int; tries int; alln int; r uuid;
begin
  select * into s from private.ai_settings;
  if not s.is_on then raise exception 'off' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  select * into a from private.access(who);
  if a.state = 'ended' then raise exception 'ended' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(7412);
  select count(*) into mine from private.ai_runs where user_id = who and status <> 'failed' and at >= a.since;
  select count(*) into tries from private.ai_runs where user_id = who and at >= private.india_day();
  select count(*) filter (where status <> 'failed') into alln from private.ai_runs where at >= private.india_day();
  if mine >= a.ai then raise exception '%', case a.state when 'trial' then 'trial_limit' else 'person_limit' end using errcode = 'P0001'; end if;
  if tries >= 60 then raise exception 'tries_limit' using errcode = 'P0001'; end if; -- failed tries are not counted above, but cannot go on all day
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id) values (who) returning id into r;
  return r;
end $$;

create or replace function public.ai_mine() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'limit', a.ai, 'state', a.state,
    'used', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= a.since),
    'today', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at > now() - interval '30 days'),
    'all', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed'),
    'recent', (select coalesce(json_agg(json_build_object('at', x.at, 'status', x.status, 'kind', x.kind)), '[]'::json) from (select r.at, r.status, r.kind from private.ai_runs r where r.user_id = auth.uid() order by r.at desc limit 20) x)
  ) from private.ai_settings s, private.access(auth.uid()) a);
end $$;

-- Admin: see who has what, add 30 paid days, or take the last ones back
create function public.admin_access(people uuid[]) returns table (id uuid, state text, until timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query select u.id, a.state, a.until from auth.users u cross join lateral private.access(u.id) a where u.id = any (people[1:100]);
end $$;
create function public.admin_paid(target uuid, the_ref text default '') returns timestamptz language plpgsql security definer set search_path = '' as $$
declare a record; t text; mine text; s timestamptz; e timestamptz; v_ref text := btrim(coalesce(the_ref, ''));
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7413);
  select u.email into t from auth.users u where u.id = target;
  if t is null then raise exception 'That account no longer exists' using errcode = 'P0002'; end if;
  if v_ref <> '' and exists (select 1 from private.paid_months x where x.ref = v_ref) then raise exception 'That payment is already recorded' using errcode = 'P0001'; end if;
  select * into a from private.access(target);
  -- paying again adds 30 days after the last ones. Paying during the trial opens the paid period now and keeps the trial days left.
  s := case when a.state = 'paid' then a.until else now() end;
  e := case when a.state = 'trial' then a.until else s end + interval '30 days';
  insert into private.paid_months (user_id, starts, ends, ref) values (target, s, e, v_ref);
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'paid', t);
  return e;
end $$;
create function public.admin_unpaid(target uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t text; mine text;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select u.email into t from auth.users u where u.id = target;
  delete from private.paid_months where id = (select x.id from private.paid_months x where x.user_id = target and x.ends > now() order by x.ends desc limit 1);
  if not found then raise exception 'There are no paid days to take back' using errcode = 'P0001'; end if;
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'unpaid', t);
end $$;
revoke all on function public.admin_access(uuid[]), public.admin_paid(uuid, text), public.admin_unpaid(uuid) from public, anon;
grant execute on function public.admin_access(uuid[]), public.admin_paid(uuid, text), public.admin_unpaid(uuid) to authenticated;
