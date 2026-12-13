import Link from 'next/link';
import Brand from './Brand';
import SiteFooter from './SiteFooter';
import ThemeToggle from './ThemeToggle';
import { WalletButton } from './Wallet';

export default function SiteFrame({ children }: { children: React.ReactNode }) {
  return <>
    <header className="site-bar"><Brand />
      <nav className="site-nav" aria-label="Site"><Link href="/#features">Features</Link><Link href="/#costs">The catch</Link><Link href="/#how">How it works</Link><Link href="/#questions">Questions</Link><Link href="/docs">Docs</Link></nav>
      <div className="row nowrap"><ThemeToggle /><WalletButton /><Link className="btn sm primary" href="/app">Open app</Link></div></header>
    <main className="site">{children}</main>
    <SiteFooter />
  </>;
}
