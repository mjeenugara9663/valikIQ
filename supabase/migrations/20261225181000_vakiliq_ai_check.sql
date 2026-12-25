-- AI help: a second pass checks every point, so a run has two more steps. Lower the daily total.
alter table private.ai_runs drop constraint ai_runs_status_check;
alter table private.ai_runs add constraint ai_runs_status_check check (status in ('finding', 'found', 'writing', 'done', 'checking', 'checked', 'failed'));
alter table private.ai_settings alter column everyone_day set default 25;
update private.ai_settings set everyone_day = 25;
drop function public.ai_next(uuid, uuid);
create function public.ai_next(who uuid, run uuid, step text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = case step when 'write' then 'writing' else 'checking' end
    where r.id = run and r.user_id = who and r.at > now() - interval '30 minutes' and r.status = case step when 'write' then 'found' when 'check' then 'done' end;
  return found;
end $$;
revoke all on function public.ai_next(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_next(uuid, uuid, text) to service_role;
