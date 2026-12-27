-- Reports about AI drafts, sent from the page the draft is on. The draft itself is not kept.
create table private.ai_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  page text not null check (page ~ '^[a-z-]{1,40}$'),
  why text not null check (why in ('wrong', 'harmful', 'personal', 'other')),
  note text not null default '' check (char_length(note) <= 1000)
);
create index ai_reports_user on private.ai_reports (user_id, at);
create index ai_reports_at on private.ai_reports (at desc);
alter table private.ai_reports enable row level security;
revoke all on private.ai_reports from public, anon, authenticated;

create function public.ai_report(the_page text, the_why text, the_note text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.suspended() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from private.ai_reports r where r.user_id = auth.uid() and r.at > now() - interval '1 day') >= 20 then raise exception 'Too many reports today' using errcode = 'P0001'; end if;
  insert into private.ai_reports (user_id, page, why, note) values (auth.uid(), the_page, the_why, coalesce(the_note, ''));
end $$;

create function public.ai_reports() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select coalesce(json_agg(x), '[]'::json) from (select r.at, r.page, r.why, r.note, u.email::text as email from private.ai_reports r join auth.users u on u.id = r.user_id order by r.at desc limit 100) x);
end $$;
revoke all on function public.ai_report(text, text, text), public.ai_reports() from public, anon;
grant execute on function public.ai_report(text, text, text), public.ai_reports() to authenticated;
