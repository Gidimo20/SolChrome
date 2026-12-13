-- Run after supabase-chat.sql and supabase-chat-moderation.sql, then set CHAT_REQUIRE_SIGN_IN=true.
-- Guests can read; only signed-in people can post, react or report, and each name belongs to one person.
revoke insert on public.chat_messages from anon;
revoke execute on function public.set_reaction(uuid, text, text), public.clear_reaction(uuid, text), public.report_message(uuid, text) from anon;

alter table public.chat_messages add column if not exists user_id uuid default auth.uid();

create table if not exists public.chat_names (
  name_key text primary key,
  user_id uuid not null
);
alter table public.chat_names enable row level security;
revoke all on public.chat_names from anon, authenticated;

create or replace function public.claim_chat_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  new.user_id := auth.uid();
  -- "Guest" is what people get when they leave the name blank, so nobody can own it.
  if lower(trim(new.author_name)) = 'guest' then return new; end if;
  insert into chat_names (name_key, user_id) values (lower(trim(new.author_name)), auth.uid()) on conflict do nothing;
  if (select user_id from chat_names where name_key = lower(trim(new.author_name))) <> auth.uid() then
    raise exception 'NAME_TAKEN';
  end if;
  return new;
end $$;
drop trigger if exists chat_claim_name on public.chat_messages;
create trigger chat_claim_name before insert on public.chat_messages for each row execute function public.claim_chat_name();

-- A signed-in vote or report always counts as that person, whatever key the request carries.
create or replace function public.set_reaction(p_message uuid, p_user text, p_reaction text) returns void
language sql security definer set search_path = public as $$
  insert into chat_reactions (message_id, user_key, reaction) values (p_message, coalesce(auth.uid()::text, p_user), p_reaction)
  on conflict (message_id, user_key) do update set reaction = excluded.reaction
$$;
create or replace function public.report_message(p_message uuid, p_reporter text) returns void
language sql security definer set search_path = public as $$
  insert into chat_reports (message_id, reporter_key) values (p_message, coalesce(auth.uid()::text, p_reporter)) on conflict do nothing
$$;
