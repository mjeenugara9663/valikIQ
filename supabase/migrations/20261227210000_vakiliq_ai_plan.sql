-- AI case plan: counted with the other AI drafts, one plan is one draft, and not more than 2 plans in a period. The questions can be answered within 24 hours.
alter table private.ai_runs drop constraint ai_runs_kind_check;
alter table private.ai_runs add constraint ai_runs_kind_check check (kind in ('case', 'reply', 'plaint', 'application', 'written', 'cross', 'opinion', 'plan'));
create or replace function public.ai_next(who uuid, run uuid, step text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = case step when 'write' then 'writing' else 'checking' end
    where r.id = run and r.user_id = who and r.at > now() - case when r.kind in ('reply', 'written', 'plan') then interval '24 hours' else interval '30 minutes' end and r.status = case step when 'write' then 'found' when 'check' then 'done' end;
  return found;
end $$;

-- Not more than 2 AI case plans in a period: the trial, 30 free days, 30 paid days. Each also uses one of the person's AI drafts. Admins are held only to their drafts.
alter table private.ai_settings add column plan_month int not null default 2 check (plan_month between 0 and 500);
create or replace function public.ai_open(who uuid, what text) returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid; a record;
begin
  r := public.ai_start(who); -- holds the lock, so two plans started together are counted one after the other
  if what = 'plan' then
    select * into a from private.access(who);
    if a.state <> 'admin' and (select count(*) from private.ai_runs x where x.user_id = who and x.kind = 'plan' and x.status <> 'failed' and x.at >= a.since) >= (select s.plan_month from private.ai_settings s) then
      raise exception 'plan_limit' using errcode = 'P0001'; -- the run made above is undone with it
    end if;
  end if;
  update private.ai_runs set kind = what where id = r;
  return r;
end $$;

create or replace function public.ai_mine() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'limit', a.ai, 'state', a.state,
    'used', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= a.since),
    'plan_limit', case when a.state <> 'admin' then s.plan_month end,
    'plans', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.kind = 'plan' and r.status <> 'failed' and r.at >= a.since),
    'today', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at > now() - interval '30 days'),
    'all', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed'),
    'recent', (select coalesce(json_agg(json_build_object('at', x.at, 'status', x.status, 'kind', x.kind)), '[]'::json) from (select r.at, r.status, r.kind from private.ai_runs r where r.user_id = auth.uid() order by r.at desc limit 20) x)
  ) from private.ai_settings s, private.access(auth.uid()) a);
end $$;
