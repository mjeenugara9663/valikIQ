-- Top-ups: extra AI drafts and AI case plans, bought when those in the plan are used up.
-- Only adds new tables and functions. Nothing that the real site already uses is changed, so the old limits stay there until its pages call these.
-- The limits of the ₹499 plan, and the size and price of each top-up. The pages and the topup function read them from here.
create table private.ai_terms (
  id boolean primary key default true check (id),
  drafts int not null default 15 check (drafts between 0 and 500),
  plans int not null default 2 check (plans between 0 and 500),
  draft_pack int not null default 5 check (draft_pack > 0), draft_paise int not null default 19900 check (draft_paise >= 100),
  plan_pack int not null default 3 check (plan_pack > 0), plan_paise int not null default 19900 check (plan_paise >= 100)
);
insert into private.ai_terms default values;
-- Kept apart from pay_links, because the pay function gives 30 days for every paid link it finds there.
create table private.topup_links (
  id text primary key check (id ~ '^plink_[A-Za-z0-9]{1,40}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('draft', 'plan')), qty int not null check (qty > 0), paise int not null check (paise > 0),
  url text not null check (url ~ '^https://'),
  state text not null default 'open' check (state in ('open', 'paid', 'closed')),
  at timestamptz not null default now()
);
create index topup_links_user on private.topup_links (user_id, at);
create table private.topups (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('draft', 'plan')), qty int not null check (qty > 0),
  ref text not null unique check (length(ref) between 1 and 100), at timestamptz not null default now()
);
create index topups_user on private.topups (user_id);
-- The AI runs that were taken from a top-up and not from the plan. A run that failed gives its place back.
create table private.topup_uses (run uuid primary key references private.ai_runs (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade, kind text not null check (kind in ('draft', 'plan')));
create index topup_uses_user on private.topup_uses (user_id);
alter table private.ai_terms enable row level security;
alter table private.topup_links enable row level security;
alter table private.topups enable row level security;
alter table private.topup_uses enable row level security;
revoke all on private.ai_terms, private.topup_links, private.topups, private.topup_uses from public, anon, authenticated;

create function private.topup_left(who uuid, k text) returns int language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(t.qty) from private.topups t where t.user_id = who and t.kind = k), 0)
    - (select count(*) from private.topup_uses u join private.ai_runs r on r.id = u.run where u.user_id = who and u.kind = k and r.status <> 'failed'))::int
$$;
-- What the plan gives this person: drafts, or case plans
create function private.plan_gives(k text, a_state text, a_ai int) returns int language sql stable security definer set search_path = '' as $$
  select case when k = 'plan' then t.plans when a_state in ('paid', 'admin') then t.drafts else a_ai end from private.ai_terms t
$$;
-- What was used from the plan since its first day. Runs taken from a top-up are not counted.
create function private.plan_used(who uuid, k text, since timestamptz) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.ai_runs r where r.user_id = who and r.status <> 'failed' and r.at >= since and (r.kind = 'plan') = (k = 'plan') and not exists (select 1 from private.topup_uses u where u.run = r.id)
$$;
revoke all on function private.topup_left(uuid, text), private.plan_gives(text, text, int), private.plan_used(uuid, text, timestamptz) from public, anon, authenticated;

-- Starts one AI run. Like ai_open, but with the limits above, and a top-up is used when the plan has none left.
create function public.ai_open2(who uuid, what text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s private.ai_settings; a record; tries int; alln int; r uuid; k text := case when what = 'plan' then 'plan' else 'draft' end; extra boolean := false;
begin
  select * into s from private.ai_settings;
  if not s.is_on then raise exception 'off' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  select * into a from private.access(who);
  if a.state = 'ended' then raise exception 'ended' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(7412);
  select count(*) into tries from private.ai_runs where user_id = who and at >= private.india_day();
  select count(*) filter (where status <> 'failed') into alln from private.ai_runs where at >= private.india_day();
  if not private.no_ai_limit(who) and private.plan_used(who, k, a.since) >= private.plan_gives(k, a.state, a.ai) then
    extra := private.topup_left(who, k) > 0;
    if not extra then raise exception '%', case when k = 'plan' then 'plan_limit' when a.state in ('trial', 'promo') then 'trial_limit' else 'person_limit' end using errcode = 'P0001'; end if;
  end if;
  if tries >= 60 then raise exception 'tries_limit' using errcode = 'P0001'; end if;
  if alln >= s.everyone_day then raise exception 'everyone_limit' using errcode = 'P0001'; end if;
  insert into private.ai_runs (user_id, kind) values (who, what) returning id into r;
  if extra then insert into private.topup_uses (run, user_id, kind) values (r, who, k); end if;
  return r;
end $$;

-- What the signed-in person has used and has left. Adds to ai_mine.
create function public.ai_mine2() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m jsonb := public.ai_mine()::jsonb; me uuid := auth.uid(); a record; t private.ai_terms;
begin
  select * into a from private.access(me); select * into t from private.ai_terms;
  return m || jsonb_build_object('limit', private.plan_gives('draft', a.state, a.ai), 'used', private.plan_used(me, 'draft', a.since), 'plans', private.plan_used(me, 'plan', a.since),
    'plan_limit', case when not private.no_ai_limit(me) then t.plans end, 'extra', private.topup_left(me, 'draft'), 'plan_extra', private.topup_left(me, 'plan'),
    'packs', case when a.state = 'paid' and not private.no_ai_limit(me) then jsonb_build_object('draft', jsonb_build_object('qty', t.draft_pack, 'paise', t.draft_paise), 'plan', jsonb_build_object('qty', t.plan_pack, 'paise', t.plan_paise)) end);
end $$;

-- The admin page for AI limits
create function public.ai_everyone2() returns jsonb language sql stable security definer set search_path = '' as $$ select public.ai_everyone()::jsonb || jsonb_build_object('person_month', (select drafts from private.ai_terms)) $$;
create function public.ai_set2(turn_on boolean, per_person int, for_everyone int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.ai_set(turn_on, (select person_month from private.ai_settings), for_everyone); -- checks that this is an admin, and leaves the old limit alone
  update private.ai_terms set drafts = per_person where id;
end $$;

-- For the topup function only (service role)
create function public.topup_open(who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  return (select jsonb_build_object('email', u.email, 'name', left(coalesce(u.raw_user_meta_data ->> 'name', ''), 50),
    'may', case when private.no_ai_limit(who) then 'nolimit' when (select a.state from private.access(who) a) <> 'paid' then 'planfirst' else 'yes' end,
    'packs', (select jsonb_build_object('draft', jsonb_build_object('qty', t.draft_pack, 'paise', t.draft_paise), 'plan', jsonb_build_object('qty', t.plan_pack, 'paise', t.plan_paise)) from private.ai_terms t),
    'today', (select count(*) from private.topup_links l where l.user_id = who and l.at > now() - interval '1 day'),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'url', x.url, 'kind', x.kind, 'qty', x.qty, 'paise', x.paise, 'fresh', x.at > now() - interval '12 hours') order by x.at desc), '[]'::jsonb)
      from (select * from private.topup_links l where l.user_id = who and l.state = 'open' order by l.at desc limit 10) x)
  ) from auth.users u where u.id = who);
end $$;
create function public.topup_new(who uuid, link text, link_url text, what text, how_many int, amount int) returns void language sql security definer set search_path = '' as $$
  insert into private.topup_links (id, user_id, url, kind, qty, paise) values (link, who, link_url, what, how_many, amount)
$$;
create function public.topup_closed(link text) returns void language sql security definer set search_path = '' as $$ update private.topup_links set state = 'closed' where id = link and state = 'open' $$;
-- Returns true when the top-up was added now, false when this link or payment was already counted
create function public.topup_done(link text, payment text) returns boolean language plpgsql security definer set search_path = '' as $$
declare l private.topup_links; t text;
begin
  if coalesce(btrim(payment), '') = '' then raise exception 'payment' using errcode = 'P0001'; end if;
  select * into l from private.topup_links where id = link for update;
  if not found then raise exception 'link' using errcode = 'P0001'; end if;
  if l.state = 'paid' then return false; end if;
  update private.topup_links set state = 'paid' where id = link;
  insert into private.topups (user_id, kind, qty, ref) values (l.user_id, l.kind, l.qty, payment) on conflict (ref) do nothing;
  if not found then return false; end if;
  select u.email into t from auth.users u where u.id = l.user_id;
  insert into private.admin_log (admin_email, action, target_email) values ('Razorpay', 'bought a top-up', t);
  return true;
end $$;

-- For admins: who has top-ups left, and taking one back after a refund. Only a top-up that is wholly unused can be taken back.
create function public.admin_topups(people uuid[]) returns table (id uuid, draft_left int, plan_left int) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query select u.id, private.topup_left(u.id, 'draft'), private.topup_left(u.id, 'plan') from auth.users u where u.id = any (people[1:100]);
end $$;
create function public.admin_topup_back(target uuid, what text) returns void language plpgsql security definer set search_path = '' as $$
declare x private.topups; t text; mine text;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7412);
  select * into x from private.topups y where y.user_id = target and y.kind = what order by y.id desc limit 1;
  if not found or x.qty > private.topup_left(target, what) then raise exception 'There is no unused top-up to take back' using errcode = 'P0001'; end if;
  delete from private.topups where id = x.id;
  select u.email into t from auth.users u where u.id = target; select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'lost their last top-up', t);
end $$;

revoke all on function public.ai_open2(uuid, text), public.topup_open(uuid), public.topup_new(uuid, text, text, text, int, int), public.topup_closed(text), public.topup_done(text, text) from public, anon, authenticated;
grant execute on function public.ai_open2(uuid, text), public.topup_open(uuid), public.topup_new(uuid, text, text, text, int, int), public.topup_closed(text), public.topup_done(text, text) to service_role;
revoke all on function public.ai_mine2(), public.ai_everyone2(), public.ai_set2(boolean, int, int), public.admin_topups(uuid[]), public.admin_topup_back(uuid, text) from public, anon;
grant execute on function public.ai_mine2(), public.ai_everyone2(), public.ai_set2(boolean, int, int), public.admin_topups(uuid[]), public.admin_topup_back(uuid, text) to authenticated;
