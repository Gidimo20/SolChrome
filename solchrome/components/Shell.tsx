'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import Brand from './Brand';
import Icon, { type IconName } from './Icon';
import { AppFooter } from './SiteFooter';
import ThemeToggle from './ThemeToggle';
import TokenSearch from './TokenSearch';
import { WalletButton } from './Wallet';
import { AlertBell, WatchlistProvider } from './Watchlist';
import { useLivePrice } from '@/hooks/useLivePrice';
import { usePolling } from '@/hooks/usePolling';
import { usd } from '@/lib/format';

const nav: Array<[string, IconName, string]> = [
  ['/app', 'overview', 'Overview'], ['/arbitrage', 'arbitrage', 'Arbitrage'], ['/markets', 'markets', 'Markets'],
  ['/whales', 'whales', 'Whales'], ['/scanner', 'scanner', 'Scanner'], ['/community', 'chat', 'Chat'],
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [price, setPrice] = useState<number | null>(null);
  const [feed, setFeed] = useState<'connecting' | 'live' | 'down'>('connecting');

  usePolling(async () => {
    try {
      const response = await fetch('/api/price', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPrice(data.price);
      setFeed('live');
    } catch { setFeed('down'); }
  }, 10_000);

  const live = useLivePrice('SOLUSDT');

  const links = (className?: string) => nav.map(([href, icon, label]) =>
    <Link key={href} href={href} className={className} aria-current={path === href ? 'page' : undefined}><Icon name={icon} />{label}</Link>);

  return <WatchlistProvider>
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Main">{links('nav-item')}</nav>
      <div className="side-foot"><Link href="/docs">Help</Link><Link href="/status">Status</Link><Link href="/risk">Risk</Link></div>
    </aside>
    <div className="main">
      <header className="topbar">
        <span className="status"><i className={'dot ' + (live || feed === 'live' ? 'ok' : feed === 'down' ? 'bad' : '')} />
          {live ? <>SOL {usd(live)} <span className="muted feed-name">live · Binance</span></> : feed === 'live' ? 'SOL ' + usd(price) : feed === 'down' ? 'Price feed down' : 'Connecting'}</span>
        <TokenSearch />
        <div className="row nowrap"><AlertBell /><ThemeToggle /><WalletButton /></div>
      </header>
      <main className="content">{children}</main>
      <AppFooter />
    </div>
    <nav className="tabbar" aria-label="Main mobile">{links()}</nav>
  </WatchlistProvider>;
}
