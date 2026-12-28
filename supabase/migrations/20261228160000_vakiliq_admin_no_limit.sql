-- Admins have no limit on AI drafts, as they already have none on AI plans. The daily limit for the whole site and the 60 tries a day still hold for everyone.
create or replace function private.ai_begin(who uuid, what text) returns uuid language plpgsql security definer set search_path = '' as $$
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
  if a.state <> 'admin' then
    if what = 'plan' then
      if mine >= s.plan_month then raise exception 'plan_limit' using errcode = 'P0001'; end if;
    elsif mine >= a.ai then raise exception '%', case when a.state in ('trial', 'promo') then 'trial_limit' else 'person_limit' end using errcode = 'P0001'; end if;
  end if;
  if tries >= 60 then raise exception 'tries_limit' using errcode = 'P0001'; end if; -- failed tries are not counted above, but cannot go on all day
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id, kind) values (who, what) returning id into r;
  return r;
end $$;
