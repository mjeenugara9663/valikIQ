-- People listed in private.ai_unlimited have no limit on AI drafts and AI plans, like admins. They get no admin rights, and their trial or paid days end as usual.
-- To add someone: insert into private.ai_unlimited (user_id) select id from auth.users where email = '...'; Delete the row to bring the limits back.
create table private.ai_unlimited (user_id uuid primary key references auth.users (id) on delete cascade, at timestamptz not null default now());
alter table private.ai_unlimited enable row level security;
revoke all on private.ai_unlimited from public, anon, authenticated;
create function private.no_ai_limit(who uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.admins a where a.user_id = who) or exists (select 1 from private.ai_unlimited x where x.user_id = who) $$;
revoke all on function private.no_ai_limit(uuid) from public, anon, authenticated;
do $m$ declare d text; n text; begin
  d := pg_get_functiondef('private.ai_begin(uuid,text)'::regprocedure); n := replace(d, 'if a.state <> ''admin'' then', 'if not private.no_ai_limit(who) then'); if n = d then raise exception 'ai_begin was not changed'; end if; execute n;
  d := pg_get_functiondef('public.ai_mine()'::regprocedure); n := replace(d, 'case when a.state <> ''admin'' then s.plan_month end,', 'case when not private.no_ai_limit(auth.uid()) then s.plan_month end, ''no_limit'', private.no_ai_limit(auth.uid()),'); if n = d then raise exception 'ai_mine was not changed'; end if; execute n;
  d := pg_get_functiondef('public.my_access()'::regprocedure); n := replace(d, '''now'', now())', '''now'', now(), ''no_limit'', private.no_ai_limit(auth.uid()))'); if n = d then raise exception 'my_access was not changed'; end if; execute n;
end $m$;
