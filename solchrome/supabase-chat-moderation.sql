-- Run once in the Supabase SQL editor, after supabase-chat.sql.
-- Adds reporting, hides a message after three reports, keeps reaction keys private and counts
-- reactions in the database. Run it again if you ever re-run supabase-chat.sql.
-- If chat sign-in is on, always run supabase-chat-auth.sql again after this file.
alter table public.chat_messages add column if not exists hidden boolean not null default false;

create table if not exists public.chat_reports (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  reporter_key text not null check (char_length(reporter_key) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (message_id, reporter_key)
);

alter table public.chat_reports enable row level security;
-- Reports are written through a function; the table itself is closed to the public key.
drop policy if exists "report insert" on public.chat_reports;
revoke all on public.chat_reports from anon, authenticated;

create or replace function public.report_message(p_message uuid, p_reporter text) returns void
language sql security definer set search_path = public as $$
  insert into chat_reports (message_id, reporter_key) values (p_message, p_reporter) on conflict do nothing
$$;
revoke all on function public.report_message(uuid, text) from public;
grant execute on function public.report_message(uuid, text) to anon, authenticated;

-- Hidden messages can no longer be read through the public key.
drop policy if exists "chat read" on public.chat_messages;
create policy "chat read" on public.chat_messages for select using (not hidden);

create or replace function public.hide_reported_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from chat_reports where message_id = new.message_id) >= 3 then
    update chat_messages set hidden = true where id = new.message_id;
  end if;
  return new;
end $$;

drop trigger if exists chat_report_hide on public.chat_reports;
create trigger chat_report_hide after insert on public.chat_reports
  for each row execute function public.hide_reported_message();

-- To hide a message yourself: update public.chat_messages set hidden = true where id = '...';

-- Reaction keys are secret: if anyone can read them, anyone can change other people's votes.
-- Writes and counts go through functions, and the table itself is closed to the public key.
revoke select, insert, update on public.chat_reactions from anon, authenticated;

create or replace function public.set_reaction(p_message uuid, p_user text, p_reaction text) returns void
language sql security definer set search_path = public as $$
  insert into chat_reactions (message_id, user_key, reaction) values (p_message, p_user, p_reaction)
  on conflict (message_id, user_key) do update set reaction = excluded.reaction
$$;

create or replace function public.clear_reaction(p_message uuid, p_user text) returns void
language sql security definer set search_path = public as $$
  delete from chat_reactions where message_id = p_message and user_key = coalesce(auth.uid()::text, p_user)
$$;

create or replace function public.reaction_counts(p_ids uuid[])
returns table (message_id uuid, likes bigint, dislikes bigint)
language sql stable security definer set search_path = public as $$
  select r.message_id, count(*) filter (where r.reaction = 'like'), count(*) filter (where r.reaction = 'dislike')
  from chat_reactions r join chat_messages m on m.id = r.message_id and not m.hidden
  where r.message_id = any(p_ids)
  group by r.message_id
$$;

revoke all on function public.set_reaction(uuid, text, text), public.clear_reaction(uuid, text), public.reaction_counts(uuid[]) from public;
grant execute on function public.set_reaction(uuid, text, text), public.clear_reaction(uuid, text), public.reaction_counts(uuid[]) to anon, authenticated;
