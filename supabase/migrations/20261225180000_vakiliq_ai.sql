-- AI help: who used it, how much, and the daily limits. What people type is never stored here.
create table private.ai_settings (
  id boolean primary key default true check (id),
  is_on boolean not null default true,
  person_day int not null default 10 check (person_day between 0 and 500),
  everyone_day int not null default 60 check (everyone_day between 0 and 10000)
);
insert into private.ai_settings default values;
create table private.ai_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  status text not null default 'finding' check (status in ('finding', 'found', 'writing', 'done', 'failed')),
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  rupees numeric(10, 4) not null default 0
);
create index ai_runs_user on private.ai_runs (user_id, at);
create index ai_runs_at on private.ai_runs (at);
alter table private.ai_settings enable row level security;
alter table private.ai_runs enable row level security;
revoke all on private.ai_settings, private.ai_runs from public, anon, authenticated;

create function private.india_day() returns timestamptz language sql stable set search_path = '' as $$
  select date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
$$;
revoke all on function private.india_day() from public, anon, authenticated;

-- The three functions below are for the ai-help server function only.
create function public.ai_start(who uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare s private.ai_settings; mine int; tries int; alln int; r uuid;
begin
  select * into s from private.ai_settings;
  if not s.is_on then raise exception 'off' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(7412);
  select count(*) filter (where status <> 'failed'), count(*) into mine, tries from private.ai_runs where user_id = who and at >= private.india_day();
  select count(*) filter (where status <> 'failed') into alln from private.ai_runs where at >= private.india_day();
  if mine >= s.person_day or tries >= s.person_day * 3 then raise exception 'person_limit' using errcode = 'P0001'; end if;
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id) values (who) returning id into r;
  return r;
end $$;

create function public.ai_next(who uuid, run uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = 'writing' where r.id = run and r.user_id = who and r.status = 'found' and r.at > now() - interval '30 minutes';
  return found;
end $$;

create function public.ai_log(run uuid, new_status text, t_in int, t_out int, cost numeric) returns void language sql security definer set search_path = '' as $$
  update private.ai_runs r set status = new_status, tokens_in = r.tokens_in + greatest(t_in, 0), tokens_out = r.tokens_out + greatest(t_out, 0), rupees = r.rupees + greatest(cost, 0) where r.id = run
$$;
revoke all on function public.ai_start(uuid), public.ai_next(uuid, uuid), public.ai_log(uuid, text, int, int, numeric) from public, anon, authenticated;
grant execute on function public.ai_start(uuid), public.ai_next(uuid, uuid), public.ai_log(uuid, text, int, int, numeric) to service_role;

-- What a signed-in person sees about their own use.
create function public.ai_mine() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'limit', s.person_day,
    'today', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at > now() - interval '30 days'),
    'all', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed'),
    'recent', (select coalesce(json_agg(json_build_object('at', x.at, 'status', x.status)), '[]'::json) from (select r.at, r.status from private.ai_runs r where r.user_id = auth.uid() order by r.at desc limit 20) x)
  ) from private.ai_settings s);
end $$;

-- What an admin sees about everyone. Counts and cost only.
create function public.ai_everyone() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'person_day', s.person_day, 'everyone_day', s.everyone_day,
    'today', (select count(*) from private.ai_runs r where r.status <> 'failed' and r.at >= private.india_day()),
    'today_rs', (select coalesce(sum(r.rupees), 0) from private.ai_runs r where r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.status <> 'failed' and r.at > now() - interval '30 days'),
    'month_rs', (select coalesce(sum(r.rupees), 0) from private.ai_runs r where r.at > now() - interval '30 days'),
    'people', (select coalesce(json_agg(p), '[]'::json) from (
      select u.email, left(u.raw_user_meta_data ->> 'name', 100) as name, count(*) filter (where r.status <> 'failed') as cases, count(*) filter (where r.status = 'failed') as failed,
        sum(r.tokens_in) as tokens_in, sum(r.tokens_out) as tokens_out, sum(r.rupees) as rupees, max(r.at) as last
      from private.ai_runs r join auth.users u on u.id = r.user_id where r.at > now() - interval '30 days' group by u.id order by sum(r.rupees) desc limit 100) p)
  ) from private.ai_settings s);
end $$;

create function public.ai_set(turn_on boolean, per_person int, for_everyone int) returns void language plpgsql security definer set search_path = '' as $$
declare mine text;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update private.ai_settings set is_on = turn_on, person_day = per_person, everyone_day = for_everyone where id;
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, case when turn_on then 'ai_on' else 'ai_off' end, 'AI help');
end $$;
revoke all on function public.ai_mine(), public.ai_everyone(), public.ai_set(boolean, int, int) from public, anon;
grant execute on function public.ai_mine(), public.ai_everyone(), public.ai_set(boolean, int, int) to authenticated;
