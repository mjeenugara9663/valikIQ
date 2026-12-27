-- AI case plan: counted with the other AI drafts, one plan is one draft. The questions can be answered within 24 hours.
alter table private.ai_runs drop constraint ai_runs_kind_check;
alter table private.ai_runs add constraint ai_runs_kind_check check (kind in ('case', 'reply', 'plaint', 'application', 'written', 'cross', 'opinion', 'plan'));
create or replace function public.ai_next(who uuid, run uuid, step text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select is_on from private.ai_settings) or exists (select 1 from auth.users u where u.id = who and u.banned_until > now()) then return false; end if;
  update private.ai_runs r set status = case step when 'write' then 'writing' else 'checking' end
    where r.id = run and r.user_id = who and r.at > now() - case when r.kind in ('reply', 'written', 'plan') then interval '24 hours' else interval '30 minutes' end and r.status = case step when 'write' then 'found' when 'check' then 'done' end;
  return found;
end $$;
