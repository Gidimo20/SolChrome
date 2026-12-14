import Radar from '@/components/Radar';
import { WatchlistPanel } from '@/components/Watchlist';

export const metadata = { title: 'Arbitrage' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Arbitrage</h1><p>Compare Solana DEXs and watch the tokens you care about. Open a token to trade a route from your own wallet.</p></div>
    <div className="stack"><WatchlistPanel /><Radar /></div>
  </>;
}
