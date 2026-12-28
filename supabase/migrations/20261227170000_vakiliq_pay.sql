-- Razorpay. The pay function makes a payment link for a signed-in person, asks Razorpay whether it was paid, and only then calls pay_done.
-- The browser never says that something was paid. No card number, UPI ID or phone number is kept here.
create table private.pay_links (
  id text primary key check (id ~ '^plink_[A-Za-z0-9]{1,40}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null check (url ~ '^https://'),
  paise int not null check (paise > 0),
  state text not null default 'open' check (state in ('open', 'paid', 'closed')),
  at timestamptz not null default now()
);
create index pay_links_user on private.pay_links (user_id, at);
alter table private.pay_links enable row level security;
revoke all on private.pay_links from public, anon, authenticated;

-- One way to add 30 paid days, used by the admin button and by Razorpay. Paying again adds 30 days after the last ones.
-- Paying during the trial opens the paid period now and keeps the trial days left.
create function private.add_paid(target uuid, v_ref text) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare a record; s timestamptz; e timestamptz;
begin
  perform pg_advisory_xact_lock(7413);
  if v_ref <> '' and exists (select 1 from private.paid_months x where x.ref = v_ref) then raise exception 'That payment is already recorded' using errcode = 'P0001'; end if;
  select * into a from private.access(target);
  s := case when a.state = 'paid' then a.until else now() end;
  e := case when a.state = 'trial' then a.until else s end + interval '30 days';
  insert into private.paid_months (user_id, starts, ends, ref) values (target, s, e, v_ref);
  return e;
end $$;
revoke all on function private.add_paid(uuid, text) from public, anon, authenticated;

create or replace function public.admin_paid(target uuid, the_ref text default '') returns timestamptz language plpgsql security definer set search_path = '' as $$
declare t text; mine text; e timestamptz;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select u.email into t from auth.users u where u.id = target;
  if t is null then raise exception 'That account no longer exists' using errcode = 'P0002'; end if;
  e := private.add_paid(target, btrim(coalesce(the_ref, '')));
  select u.email into mine from auth.users u where u.id = auth.uid();
  insert into private.admin_log (admin_email, action, target_email) values (mine, 'paid', t);
  return e;
end $$;

-- For the pay function only (service role)
create function public.pay_open(who uuid) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then raise exception 'nobody' using errcode = 'P0001'; end if;
  return (select json_build_object('email', u.email, 'name', left(coalesce(u.raw_user_meta_data ->> 'name', ''), 50),
    'today', (select count(*) from private.pay_links l where l.user_id = who and l.at > now() - interval '1 day'),
    'links', (select coalesce(json_agg(json_build_object('id', x.id, 'url', x.url, 'paise', x.paise, 'fresh', x.at > now() - interval '12 hours') order by x.at desc), '[]'::json)
      from (select * from private.pay_links l where l.user_id = who and l.state = 'open' order by l.at desc limit 10) x)
  ) from auth.users u where u.id = who);
end $$;
create function public.pay_new(who uuid, link text, link_url text, amount int) returns void language sql security definer set search_path = '' as $$
  insert into private.pay_links (id, user_id, url, paise) values (link, who, link_url, amount)
$$;
create function public.pay_closed(link text) returns void language sql security definer set search_path = '' as $$
  update private.pay_links set state = 'closed' where id = link and state = 'open'
$$;
-- Returns true when the days were added now, false when this link or payment was already counted.
create function public.pay_done(link text, payment text) returns boolean language plpgsql security definer set search_path = '' as $$
declare l private.pay_links; t text;
begin
  if coalesce(btrim(payment), '') = '' then raise exception 'payment' using errcode = 'P0001'; end if;
  select * into l from private.pay_links where id = link for update;
  if not found then raise exception 'link' using errcode = 'P0001'; end if;
  if l.state = 'paid' then return false; end if;
  update private.pay_links set state = 'paid' where id = link;
  perform pg_advisory_xact_lock(7413);
  if exists (select 1 from private.paid_months x where x.ref = payment) then return false; end if; -- an admin already marked it by hand
  perform private.add_paid(l.user_id, payment);
  select u.email into t from auth.users u where u.id = l.user_id;
  insert into private.admin_log (admin_email, action, target_email) values ('Razorpay', 'paid', t);
  return true;
end $$;
revoke all on function public.pay_open(uuid), public.pay_new(uuid, text, text, int), public.pay_closed(text), public.pay_done(text, text) from public, anon, authenticated;
grant execute on function public.pay_open(uuid), public.pay_new(uuid, text, text, int), public.pay_closed(text), public.pay_done(text, text) to service_role;
