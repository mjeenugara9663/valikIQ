-- AI replies to notices: counted with case studies, marked separately. A reply can wait a day for the client's answers.
alter table private.ai_runs add column kind text not null default 'case' check (kind in ('case', 'reply'));
create function public.ai_open(who uuid, what text) returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  r := public.ai_start(who);
  update private.ai_runs set kind = what where id = r;
  return r;
end $$;
revoke all on function public.ai_open(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_open(uuid, text) to service_role;
create or replace function public.ai_next(who uuid, run uuid, step text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = case step when 'write' then 'writing' else 'checking' end
    where r.id = run and r.user_id = who and r.at > now() - case r.kind when 'reply' then interval '24 hours' else interval '30 minutes' end and r.status = case step when 'write' then 'found' when 'check' then 'done' end;
  return found;
end $$;
create or replace function public.ai_mine() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select json_build_object('on', s.is_on, 'limit', s.person_day,
    'today', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at >= private.india_day()),
    'month', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed' and r.at > now() - interval '30 days'),
    'all', (select count(*) from private.ai_runs r where r.user_id = auth.uid() and r.status <> 'failed'),
    'recent', (select coalesce(json_agg(json_build_object('at', x.at, 'status', x.status, 'kind', x.kind)), '[]'::json) from (select r.at, r.status, r.kind from private.ai_runs r where r.user_id = auth.uid() order by r.at desc limit 20) x)
  ) from private.ai_settings s);
end $$;
