-- VakilIQ admin: see who has signed up, suspend or restore accounts, add or remove admins.
-- Admins cannot read anyone's desk entries here; they only see how many there are.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table private.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_email text not null,
  action text not null,
  target_email text not null
);
alter table private.admins enable row level security;
alter table private.admin_log enable row level security;
revoke all on private.admins, private.admin_log from public, anon, authenticated;

create function private.suspended() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = auth.uid() and banned_until > now())
$$;
create function private.admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now()))
$$;
revoke all on function private.suspended(), private.admin() from public, anon;
grant execute on function private.suspended(), private.admin() to authenticated;

-- A suspended person loses their desk at once, even if they are still signed in somewhere.
create policy "Not while suspended" on public.desk_items as restrictive for all to authenticated
  using (not (select private.suspended())) with check (not (select private.suspended()));

create function public.is_admin() returns boolean language sql stable security invoker set search_path = '' as $$ select private.admin() $$;

create function public.admin_people(search text default '', page int default 0) returns table (
  id uuid, email text, name text, city text, interest text, joined timestamptz, last_seen timestamptz,
  confirmed boolean, suspended boolean, admin boolean, entries bigint, total bigint
) language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(search, '')));
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, left(u.raw_user_meta_data ->> 'name', 100), left(u.raw_user_meta_data ->> 'city', 120), left(u.raw_user_meta_data ->> 'interest', 60),
      u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false),
      exists (select 1 from private.admins a where a.user_id = u.id),
      (select count(*) from public.desk_items d where d.user_id = u.id), count(*) over ()
    from auth.users u
    where q = '' or position(q in lower(coalesce(u.email, '') || ' ' || coalesce(u.raw_user_meta_data ->> 'name', '') || ' ' || coalesce(u.raw_user_meta_data ->> 'city', ''))) > 0
    order by u.created_at desc limit 50 offset greatest(page, 0) * 50;
end $$;

create function public.admin_totals() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select json_build_object('people', count(*), 'week', count(*) filter (where created_at > now() - interval '7 days'),
    'active', count(*) filter (where last_sign_in_at > now() - interval '7 days'), 'suspended', count(*) filter (where banned_until > now())) from auth.users);
end $$;

create function public.admin_history() returns table (at timestamptz, admin_email text, action text, target_email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query select l.at, l.admin_email, l.action, l.target_email from private.admin_log l order by l.id desc limit 50;
end $$;

create function public.admin_act(target uuid, what text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t text; mine text; is_adm boolean; conf boolean; banned boolean;
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7411);
  select u.email, u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false) into t, conf, banned from auth.users u where u.id = target for update;
  if t is null then raise exception 'That account no longer exists' using errcode = 'P0002'; end if;
  if target = me then raise exception 'You cannot change your own access' using errcode = 'P0001'; end if;
  is_adm := exists (select 1 from private.admins a where a.user_id = target);
  if what = 'suspend' then
    if is_adm then raise exception 'Remove their admin access first' using errcode = 'P0001'; end if;
    update auth.users set banned_until = now() + interval '100 years' where auth.users.id = target;
    delete from auth.sessions where user_id = target;
  elsif what = 'restore' then
    update auth.users set banned_until = null where auth.users.id = target;
  elsif what = 'make_admin' then
    if not conf or banned then raise exception 'Only a confirmed, active account can be an admin' using errcode = 'P0001'; end if;
    insert into private.admins (user_id, added_by) values (target, me) on conflict do nothing;
  elsif what = 'remove_admin' then
    delete from private.admins where user_id = target;
  else raise exception 'Unknown action' using errcode = 'P0001';
  end if;
  select u.email into mine from auth.users u where u.id = me;
  insert into private.admin_log (admin_email, action, target_email) values (mine, what, t);
end $$;

revoke all on function public.is_admin(), public.admin_people(text, int), public.admin_totals(), public.admin_history(), public.admin_act(uuid, text) from public, anon;
grant execute on function public.is_admin(), public.admin_people(text, int), public.admin_totals(), public.admin_history(), public.admin_act(uuid, text) to authenticated;
