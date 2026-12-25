-- VakilIQ accounts: each person's desk entries, visible only to them.
create table public.desk_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('matters', 'dates', 'clients', 'files', 'fees', 'team')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 100000),
  created_at timestamptz not null default now()
);
create index desk_items_owner on public.desk_items (user_id, created_at);

alter table public.desk_items enable row level security;
revoke all on public.desk_items from anon, authenticated;
grant select, insert, delete on public.desk_items to authenticated;

create policy "Read own entries" on public.desk_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own entries" on public.desk_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own entries" on public.desk_items for delete to authenticated using ((select auth.uid()) = user_id);

-- At most 2,000 entries each, so one account cannot fill the database.
create function public.desk_limit() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.desk_items where user_id = new.user_id) >= 2000 then
    raise exception 'Desk is full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.desk_limit() from public, anon, authenticated;
create trigger desk_limit before insert on public.desk_items for each row execute function public.desk_limit();

-- Lets a signed-in person delete their own account, and with it their desk.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
