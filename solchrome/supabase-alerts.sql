-- Run once in the Supabase SQL editor to enable Telegram alerts.
-- Row-level security is on with no policies, so only the service role key can reach this table.
create table if not exists public.alert_subscriptions (
  code text primary key,
  chat_id text unique,
  config jsonb not null,
  above jsonb not null default '{}',
  created_at timestamptz not null default now(),
  checked_at timestamptz
);
alter table public.alert_subscriptions enable row level security;
revoke all on public.alert_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.alert_subscriptions to service_role;
