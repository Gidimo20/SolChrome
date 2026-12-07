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

create policy "chat read" on public.chat_messages for select using (true);
create policy "chat insert" on public.chat_messages for insert with check (true);
create policy "reaction read" on public.chat_reactions for select using (true);
create policy "reaction upsert" on public.chat_reactions for insert with check (true);
create policy "reaction update" on public.chat_reactions for update using (true);
