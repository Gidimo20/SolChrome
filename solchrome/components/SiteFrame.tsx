import Link from 'next/link';
import Brand from './Brand';
import ThemeToggle from './ThemeToggle';

export default function SiteFrame({ children }: { children: React.ReactNode }) {
  return <>
    <header className="site-bar"><Brand />
      <nav className="site-nav" aria-label="Site"><Link href="/#features">Features</Link><Link href="/#how">How it works</Link><Link href="/#questions">Questions</Link><Link href="/docs">Docs</Link></nav>
      <div className="row"><ThemeToggle /><Link className="btn sm primary" href="/app">Open app</Link></div></header>
    <main className="site">{children}</main>
    <footer className="site-foot">
      <span>SolChrome · research software, not financial advice</span>
      <Link href="/docs">Docs</Link><Link href="/status">Status</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/risk">Risk</Link><a href="https://github.com/Gidimo20/SolChrome" target="_blank" rel="noreferrer">GitHub ↗</a>
    </footer>
  </>;
}
