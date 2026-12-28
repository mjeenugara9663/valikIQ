-- The 30-day plan bought inside the iPhone app. The apple function checks Apple's signature, then calls apple_done, or apple_back after a refund.
-- One row for each purchase stays when the account is deleted, without the person, so that a purchase can never be counted twice.
create table private.apple_sales (
  id text primary key check (id ~ '^[0-9]{1,40}$'), -- Apple's transaction number
  user_id uuid references auth.users (id) on delete set null,
  state text not null check (state in ('paid', 'refunded')),
  pretend boolean not null default false, -- a test purchase by an account named in APPLE_TEST_ACCOUNTS
  at timestamptz not null default now()
);
create index apple_sales_user on private.apple_sales (user_id);
alter table private.apple_sales enable row level security;
revoke all on private.apple_sales from public, anon, authenticated;

-- Returns true when the days were added now, false when this purchase was already counted for this person
create function public.apple_done(who uuid, sale text, pretend boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare s private.apple_sales; t text;
begin
  perform pg_advisory_xact_lock(7413);
  select * into s from private.apple_sales x where x.id = sale;
  if found then
    if s.state = 'refunded' then raise exception 'refunded' using errcode = 'P0001'; end if;
    if s.user_id is distinct from who then raise exception 'other' using errcode = 'P0001'; end if;
    return false;
  end if;
  insert into private.apple_sales (id, user_id, state, pretend) values (sale, who, 'paid', apple_done.pretend);
  perform private.add_paid(who, 'apple:' || sale);
  select u.email into t from auth.users u where u.id = who;
  insert into private.admin_log (admin_email, action, target_email) values (case when apple_done.pretend then 'Apple (test)' else 'Apple' end, 'paid', t);
  return true;
end $$;

-- Takes back the days of a refunded purchase. Days that were waiting behind them move forward to fill the space.
create function public.apple_back(sale text) returns void language plpgsql security definer set search_path = '' as $$
declare s private.apple_sales; t text; free timestamptz; gap interval;
begin
  perform pg_advisory_xact_lock(7413);
  select * into s from private.apple_sales x where x.id = sale;
  if not found then insert into private.apple_sales (id, state) values (sale, 'refunded'); return; end if; -- the refund came before the purchase did
  if s.state = 'refunded' then return; end if;
  update private.apple_sales set state = 'refunded' where id = sale;
  delete from private.paid_months x where x.ref = 'apple:' || sale and x.ends > now();
  if not found then return; end if;
  -- the first moment that no trial, paid or free days cover
  select greatest(now(), greatest(u.created_at, p.trial_from) + make_interval(days => p.trial_days), (select max(x.ends) from private.paid_months x where x.user_id = s.user_id and x.starts <= now()))
    into free from auth.users u, private.plan p where u.id = s.user_id;
  select min(x.starts) - free into gap from private.paid_months x where x.user_id = s.user_id and x.starts > now();
  if gap > interval '0' then update private.paid_months x set starts = x.starts - gap, ends = x.ends - gap where x.user_id = s.user_id and x.starts > now(); end if;
  select u.email into t from auth.users u where u.id = s.user_id;
  insert into private.admin_log (admin_email, action, target_email) values ('Apple refund', 'unpaid', t);
end $$;
revoke all on function public.apple_done(uuid, text, boolean), public.apple_back(text) from public, anon, authenticated;
grant execute on function public.apple_done(uuid, text, boolean), public.apple_back(text) to service_role;
