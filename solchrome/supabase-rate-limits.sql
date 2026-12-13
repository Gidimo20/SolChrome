-- Run once in the Supabase SQL editor so every server shares one set of rate limits.
-- Until then each server keeps its own count, so nothing breaks.
-- Keys are hashed before they get here, and expired rows are removed as new visitors arrive.
create unlogged table if not exists public.rate_limits (
  key text primary key check (char_length(key) between 1 and 64),
  hits integer not null,
  resets_at timestamptz not null
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one request and returns how many this key has made in the current window.
create or replace function public.take_token(p_key text, p_seconds integer) returns integer
language plpgsql security definer set search_path = public as $$
declare
  ends timestamptz := now() + make_interval(secs => least(greatest(p_seconds, 1), 3600));
  total integer;
begin
  insert into rate_limits as r (key, hits, resets_at) values (p_key, 1, ends)
  on conflict (key) do update set
    hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
    resets_at = case when r.resets_at <= now() then ends else r.resets_at end
  returning r.hits into total;
  if total = 1 then
    delete from rate_limits where key in (select l.key from rate_limits l where l.resets_at <= now() for update skip locked);
  end if;
  return total;
end $$;
revoke all on function public.take_token(text, integer) from public;
grant execute on function public.take_token(text, integer) to anon, authenticated;
