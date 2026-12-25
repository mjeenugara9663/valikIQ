-- The law files on the website are encrypted. This gives the key to signed-in accounts that are not suspended.
-- The key itself is not in this repository. It is stored in private.library_key (see README).
create table if not exists private.library_key (
  id boolean primary key default true check (id),
  key text not null,
  changed_at timestamptz not null default now()
);
alter table private.library_key enable row level security;
revoke all on private.library_key from public, anon, authenticated;

create or replace function public.library_key() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() or not exists (select 1 from auth.users u where u.id = auth.uid()) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return (select k.key from private.library_key k);
end $$;
revoke all on function public.library_key() from public, anon;
grant execute on function public.library_key() to authenticated;
