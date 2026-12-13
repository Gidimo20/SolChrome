'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { compactUsd, shortAddress } from '@/lib/format';
import { isSolanaAddress } from '@/lib/solana';

type Hit = { mint: string; name: string; symbol: string; coingeckoId?: string | null; liquidityUsd?: number; volume24hUsd: number };
type Option = { href: string; title: string; detail: string; unlisted?: boolean };

export default function TokenSearch() {
  const router = useRouter();
  const box = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'failed'>('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = query.trim();
  const isAddress = Boolean(isSolanaAddress(term));

  useEffect(() => {
    setHits([]); setActive(0);
    if (term.length < 2 || isAddress) return setState('idle');
    setState('loading');
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/token-search?q=' + encodeURIComponent(term), { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        const wanted = term.toLowerCase().replace(/^\$/, '');
        const exact = (hit: Hit) => Number(hit.symbol.toLowerCase().replace(/^\$/, '') === wanted);
        // Anyone can copy a ticker and fund a big pool, so a token CoinGecko lists always comes first.
        setHits([...(data.pools || []), ...(data.rwaTokens || [])].sort((a: Hit, b: Hit) => exact(b) - exact(a) || Number(Boolean(b.coingeckoId)) - Number(Boolean(a.coingeckoId)) || (b.liquidityUsd ?? b.volume24hUsd) - (a.liquidityUsd ?? a.volume24hUsd)).slice(0, 6));
        setState('done');
      } catch { if (!controller.signal.aborted) setState('failed'); }
    }, 300);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [term, isAddress]);

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input,textarea,select,[contenteditable],dialog')) return;
      event.preventDefault(); box.current?.focus();
    };
    document.addEventListener('keydown', focus);
    return () => document.removeEventListener('keydown', focus);
  }, []);

  const choices: Option[] = isAddress
    ? [{ href: '/token/' + term, title: 'Open as a token', detail: shortAddress(term) }, { href: '/wallet/' + term, title: 'Open as a wallet', detail: shortAddress(term) }]
    : [...hits.map(hit => ({ href: '/token/' + hit.mint, title: hit.symbol + ' · ' + hit.name, detail: shortAddress(hit.mint) + (hit.liquidityUsd ? ' · ' + compactUsd(hit.liquidityUsd) + ' liquidity' : ''), unlisted: !hit.coingeckoId })),
      ...(term.length > 1 ? [{ href: '/markets?q=' + encodeURIComponent(term), title: 'Search all markets', detail: 'Includes tokenized stocks and ETFs' }] : [])];
  const visible = open && choices.length > 0;
  const go = (option?: Option) => { if (!option) return; setOpen(false); setQuery(''); box.current?.blur(); router.push(option.href); };

  return <div className="search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <Icon name="search" size={16} />
    <input ref={box} type="text" role="combobox" aria-label="Find a token or wallet" aria-expanded={visible} aria-controls="search-options" aria-autocomplete="list"
      aria-activedescendant={visible ? 'search-option-' + active : undefined} placeholder="Find a token or wallet" autoComplete="off" spellCheck={false} maxLength={100}
      value={query} onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (choices.length) setActive((active + (event.key === 'ArrowDown' ? 1 : choices.length - 1)) % choices.length); }
        else if (event.key === 'Enter') { event.preventDefault(); go(choices[active]); }
        else if (event.key === 'Escape') { setOpen(false); box.current?.blur(); }
      }} />
    <kbd aria-hidden="true">/</kbd>
    {visible && <div className="search-list">
      <ul id="search-options" role="listbox" aria-label="Results">{choices.map((option, index) => <li key={option.href} id={'search-option-' + index} role="option" aria-selected={index === active}
        onMouseEnter={() => setActive(index)} onMouseDown={event => event.preventDefault()} onClick={() => go(option)}><strong>{option.title}</strong><small>{option.unlisted && <span className="warn">Not listed on CoinGecko · </span>}{option.detail}</small></li>)}</ul>
      <p className="small muted" role="status">{state === 'loading' ? 'Searching…' : state === 'failed' ? 'Search is unavailable right now.' : state === 'done' && !hits.length ? 'No pools found for that name.' : state === 'done' ? 'Anyone can copy a ticker. Check the address.' : ''}</p>
    </div>}
  </div>;
}
