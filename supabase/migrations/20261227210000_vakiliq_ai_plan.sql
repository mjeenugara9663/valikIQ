-- AI case plan: 2 plans in a period, counted apart from the other AI drafts. The questions can be answered within 24 hours.
alter table private.ai_runs drop constraint ai_runs_kind_check;
alter table private.ai_runs add constraint ai_runs_kind_check check (kind in ('case', 'reply', 'plaint', 'application', 'written', 'cross', 'opinion', 'plan'));
create or replace function public.ai_next(who uuid, run uuid, step text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = case step when 'write' then 'writing' else 'checking' end
    where r.id = run and r.user_id = who and r.at > now() - case when r.kind in ('reply', 'written', 'plan') then interval '24 hours' else interval '30 minutes' end and r.status = case step when 'write' then 'found' when 'check' then 'done' end;
  return found;
end $$;

-- 2 AI case plans in a period: the trial, 30 free days, 30 paid days. They come on top of the AI drafts. Admins have no limit on plans.
alter table private.ai_settings add column plan_month int not null default 2 check (plan_month between 0 and 500);
create function private.ai_begin(who uuid, what text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s private.ai_settings; a record; mine int; tries int; alln int; r uuid;
begin
  select * into s from private.ai_settings;
  if not s.is_on then raise exception 'off' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  select * into a from private.access(who);
  if a.state = 'ended' then raise exception 'ended' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(7412);
  select count(*) into mine from private.ai_runs where user_id = who and status <> 'failed' and at >= a.since and (kind = 'plan') = (what = 'plan');
  select count(*) into tries from private.ai_runs where user_id = who and at >= private.india_day();
  select count(*) filter (where status <> 'failed') into alln from private.ai_runs where at >= private.india_day();
  if what = 'plan' then
    if a.state <> 'admin' and mine >= s.plan_month then raise exception 'plan_limit' using errcode = 'P0001'; end if;
  elsif mine >= a.ai then raise exception '%', case when a.state in ('trial', 'promo') then 'trial_limit' else 'person_limit' end using errcode = 'P0001'; end if;
  if tries >= 60 then raise exception 'tries_limit' using errcode = 'P0001'; end if; -- failed tries are not counted above, but cannot go on all day
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id, kind) values (who, what) returning id into r;
  return r;
end $$;
revoke all on function private.ai_begin(uuid, text) from public, anon, authenticated;
create or replace function public.ai_start(who uuid) returns uuid language sql security definer set search_path = '' as $$ select private.ai_begin(who, 'case') $$;
create or replace function public.ai_open(who uuid, what text) returns uuid language sql security definer set search_path = '' as $$ select private.ai_begin(who, what) $$;

create or replace function public.ai_mine() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'limit', a.ai, 'state', a.state,
    'used', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.kind <> 'plan' and r.at >= a.since),
    'plan_limit', case when a.state <> 'admin' then s.plan_month end,
    'plans', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.kind = 'plan' and r.status <> 'failed' and r.at >= a.since),
    'today', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at > now() - interval '30 days'),
    'all', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed'),
    'recent', (select coalesce(json_agg(json_build_object('at', x.at, 'status', x.status, 'kind', x.kind)), '[]'::json) from (select r.at, r.status, r.kind from private.ai_runs r where r.user_id = auth.uid() order by r.at desc limit 20) x)
  ) from private.ai_settings s, private.access(auth.uid()) a);
end $$;
