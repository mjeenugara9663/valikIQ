-- VakilIQ's own record of which law text has been compared with an official print, by whom and against what.
-- "print" is the SHA-256 of the wording that was compared. If the wording in the library changes, the check no longer counts.
create table public.law_checks (
  ref text primary key check (length(ref) between 3 and 120),
  print text not null check (print ~ '^[0-9a-f]{64}$'),
  source text not null check (length(btrim(source)) between 4 and 300),
  url text check (url is null or (url ~ '^https://' and length(url) <= 600)),
  by_name text not null default '' check (length(by_name) <= 120),
  by_user uuid references auth.users on delete set null,
  at timestamptz not null default now()
);
alter table public.law_checks enable row level security;
revoke all on public.law_checks from public, anon, authenticated;
grant select (ref, print, source, url, by_name, at) on public.law_checks to authenticated;
create policy "Signed-in people read checks" on public.law_checks for select to authenticated using (not (select private.suspended()));
create index law_checks_by_user on public.law_checks (by_user);
create function public.law_check_set(the_ref text, the_print text, the_source text, the_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  insert into public.law_checks (ref, print, source, url, by_name, by_user)
    values (the_ref, the_print, btrim(the_source), nullif(btrim(coalesce(the_url, '')), ''), coalesce((select left(u.raw_user_meta_data ->> 'name', 120) from auth.users u where u.id = auth.uid()), ''), auth.uid())
    on conflict (ref) do update set print = excluded.print, source = excluded.source, url = excluded.url, by_name = excluded.by_name, by_user = excluded.by_user, at = now();
end $$;
create function public.law_check_remove(the_ref text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  delete from public.law_checks where ref = the_ref;
end $$;
revoke all on function public.law_check_set(text, text, text, text), public.law_check_remove(text) from public, anon;
grant execute on function public.law_check_set(text, text, text, text), public.law_check_remove(text) to authenticated;
