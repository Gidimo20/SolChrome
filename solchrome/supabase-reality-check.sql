-- Run once in the Supabase SQL editor to switch on the Reality check scoreboard.
-- It also needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.
-- Row-level security is on with no policies, so only the service role key can reach this table.
create table if not exists public.gap_checks (
  mint text not null check (char_length(mint) between 32 and 44),
  -- Five-minute slot, so one token cannot be counted over and over.
  bucket bigint not null,
  gap_pct double precision not null,
  net_usd double precision not null,
  buy_venue text not null,
  sell_venue text not null,
  created_at timestamptz not null default now(),
  primary key (mint, bucket)
);
create index if not exists gap_checks_created_at on public.gap_checks (created_at desc);
alter table public.gap_checks enable row level security;
revoke all on public.gap_checks from anon, authenticated;
grant select, insert, delete on public.gap_checks to service_role;
