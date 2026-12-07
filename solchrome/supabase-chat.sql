create extension if not exists pgcrypto;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  author_role text not null default 'member',
  content text not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.chat_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_key text not null,
  reaction text not null check (reaction in ('like', 'dislike')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_key)
);

alter table public.chat_messages enable row level security;
alter table public.chat_reactions enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert on public.chat_messages to anon, authenticated;
grant select, insert, update on public.chat_reactions to anon, authenticated;
-- Make this setup script safe to run again after policy changes.
grant usage on schema public to anon, authenticated;
grant select, insert on public.chat_messages to anon, authenticated;
grant select, insert, update on public.chat_reactions to anon, authenticated;

drop policy if exists "chat read" on public.chat_messages;
drop policy if exists "chat insert" on public.chat_messages;
drop policy if exists "reaction read" on public.chat_reactions;
drop policy if exists "reaction upsert" on public.chat_reactions;
drop policy if exists "reaction update" on public.chat_reactions;

create policy "chat read"
  on public.chat_messages for select
  using (true);

-- Anonymous visitors may only publish ordinary member posts.
-- News-bot posts are inserted server-side with the Supabase service-role key,
-- which bypasses RLS. Never expose that key in browser code.
create policy "chat insert"
  on public.chat_messages for insert
  with check (
    author_role = 'member'
    and char_length(author_name) between 1 and 40
    and char_length(content) between 1 and 500
    and cardinality(tags) <= 8
  );

create policy "reaction read"
  on public.chat_reactions for select
  using (true);

create policy "reaction upsert"
  on public.chat_reactions for insert
  with check (
    char_length(user_key) between 1 and 80
    and reaction in ('like', 'dislike')
  );

create policy "reaction update"
  on public.chat_reactions for update
  using (char_length(user_key) between 1 and 80)
  with check (
    char_length(user_key) between 1 and 80
    and reaction in ('like', 'dislike')
  );
