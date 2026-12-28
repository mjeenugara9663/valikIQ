-- Promo codes: 30 free days with 5 AI drafts. Admins make them. A code works once, and an account can use one code.
create table private.promo_codes (
  code text primary key check (code ~ '^[0-9A-F]{10}$'),
  note text not null default '' check (length(note) <= 100),
  expires timestamptz not null,
  made_at timestamptz not null default now(),
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
create unique index promo_codes_person on private.promo_codes (used_by) where used_by is not null;
create table private.promo_tries (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index promo_tries_user on private.promo_tries (user_id, at);
alter table private.promo_codes enable row level security;
alter table private.promo_tries enable row level security;
revoke all on private.promo_codes, private.promo_tries from public, anon, authenticated;
alter table private.paid_months add column free_ai int check (free_ai between 0 and 500);
comment on column private.paid_months.free_ai is 'Set for free days from a promo code: how many AI drafts they include. Empty for days that were paid for.';

-- As before, with one more state, promo. Paid days win when both run at the same time.
create or replace function private.access(who uuid) returns table (state text, since timestamptz, until timestamptz, ai int)
language plpgsql stable security definer set search_path = '' as $$
declare p private.plan; m private.paid_months; t0 timestamptz; t1 timestamptz; lim int;
begin
  select s.person_month into lim from private.ai_settings s;
  if exists (select 1 from private.admins a where a.user_id = who) then return query select 'admin', private.india_month(), null::timestamptz, lim; return; end if;
  select * into m from private.paid_months x where x.user_id = who and x.starts <= now() and x.ends > now() order by (x.free_ai is not null), x.starts limit 1;
  if found then return query select case when m.free_ai is null then 'paid' else 'promo' end, m.starts, (select max(x.ends) from private.paid_months x where x.user_id = who), coalesce(m.free_ai, lim); return; end if;
  select * into p from private.plan;
  select greatest(u.created_at, p.trial_from) into t0 from auth.users u where u.id = who;
  t1 := t0 + make_interval(days => p.trial_days);
  return query select case when t1 > now() then 'trial' else 'ended' end, t0, greatest(t1, (select max(x.ends) from private.paid_months x where x.user_id = who)), p.trial_ai;
end $$;

-- Paying during free days opens the paid days now and keeps the free days left.
create or replace function private.add_paid(target uuid, v_ref text) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare a record; s timestamptz; e timestamptz;
begin
  perform pg_advisory_xact_lock(7413);
  if v_ref <> '' and exists (select 1 from private.paid_months x where x.ref = v_ref) then raise exception 'That payment is already recorded' using errcode = 'P0001'; end if;
  select * into a from private.access(target);
  s := case when a.state = 'paid' then a.until else now() end;
  e := case when a.state in ('trial', 'promo') then a.until else s end + interval '30 days';
  insert into private.paid_months (user_id, starts, ends, ref) values (target, s, e, v_ref);
  return e;
end $$;

-- Takes back paid days first. Free days that were waiting for them then start now.
create or replace function public.admin_unpaid(target uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t text; mine text; gap interval;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7413);
  select u.email into t from auth.users u where u.id = target;
  delete from private.paid_months where id = (select x.id from private.paid_months x where x.user_id = target and x.ends > now() order by (x.free_ai is not null), x.ends desc limit 1);
  if not found then raise exception 'There are no paid days to take back' using errcode = 'P0001'; end if;
  if (select a.state from private.access(target) a) = 'ended' then
    select min(x.starts) - now() into gap from private.paid_months x where x.user_id = target and x.starts > now();
    if gap is not null then update private.paid_months x set starts = x.starts - gap, ends = x.ends - gap where x.user_id = target and x.starts > now(); end if;
  end if;
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'unpaid', t);
end $$;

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
  if mine >= a.ai then raise exception '%', case when a.state in ('trial', 'promo') then 'trial_limit' else 'person_limit' end using errcode = 'P0001'; end if;
  if tries >= 60 then raise exception 'tries_limit' using errcode = 'P0001'; end if; -- failed tries are not counted above, but cannot go on all day
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id) values (who) returning id into r;
  return r;
end $$;

-- A lawyer uses a code. The free days come after the days the account already has. A refusal is returned, not raised, so that the try is counted.
create function public.promo_use(the_code text) returns json language plpgsql security definer set search_path = '' as $$
declare c private.promo_codes; a record; s timestamptz; v text := translate(regexp_replace(upper(left(coalesce(the_code, ''), 60)), '[^0-9A-Z]', '', 'g'), 'OIL', '011');
begin
  if auth.uid() is null or private.suspended() or not exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null) then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7413);
  select * into a from private.access(auth.uid());
  if a.state = 'admin' then return json_build_object('ok', false, 'why', 'admin'); end if;
  if exists (select 1 from private.promo_codes x where x.used_by = auth.uid()) then return json_build_object('ok', false, 'why', 'once'); end if;
  if (select count(*) from private.promo_tries t where t.user_id = auth.uid() and t.at > now() - interval '1 day') >= 10 then return json_build_object('ok', false, 'why', 'tries'); end if;
  insert into private.promo_tries (user_id) values (auth.uid());
  select * into c from private.promo_codes x where x.code = right(v, 10) for update;
  if not found then return json_build_object('ok', false, 'why', 'wrong'); end if;
  if c.used_at is not null then return json_build_object('ok', false, 'why', 'used'); end if;
  if c.expires <= now() then return json_build_object('ok', false, 'why', 'expired'); end if;
  update private.promo_codes set used_at = now(), used_by = auth.uid() where code = c.code;
  s := case when a.state = 'ended' then now() else a.until end;
  insert into private.paid_months (user_id, starts, ends, free_ai) values (auth.uid(), s, s + interval '30 days', 5);
  return json_build_object('ok', true);
end $$;

create function public.admin_promo_make(how_many int, valid_days int, the_note text default '') returns setof text language plpgsql security definer set search_path = '' as $$
declare mine text;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if how_many is null or how_many not between 1 and 50 or valid_days is null or valid_days not between 1 and 365 then raise exception 'Make 1 to 50 codes, for 1 to 365 days' using errcode = 'P0001'; end if;
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'promo_made', how_many || case when how_many = 1 then ' promo code' else ' promo codes' end);
  return query insert into private.promo_codes (code, note, expires)
    select upper(left(replace(gen_random_uuid()::text, '-', ''), 10)), left(btrim(coalesce(the_note, '')), 100), now() + make_interval(days => valid_days) from generate_series(1, how_many) returning promo_codes.code;
end $$;
create function public.admin_promos() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select coalesce(json_agg(json_build_object('code', x.code, 'note', x.note, 'expires', x.expires, 'used_at', x.used_at, 'email', x.email, 'over', x.expires <= now())), '[]'::json)
    from (select c.*, u.email from private.promo_codes c left join auth.users u on u.id = c.used_by order by c.made_at desc, c.code limit 300) x);
end $$;
create function public.admin_promo_stop(the_code text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update private.promo_codes set expires = now() where code = the_code and used_at is null and expires > now();
end $$;
revoke all on function public.promo_use(text), public.admin_promo_make(int, int, text), public.admin_promos(), public.admin_promo_stop(text) from public, anon;
grant execute on function public.promo_use(text), public.admin_promo_make(int, int, text), public.admin_promos(), public.admin_promo_stop(text) to authenticated;
