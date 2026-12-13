'use client';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';

const SOL = 'So11111111111111111111111111111111111111112';
const checks = [
  ['SOL price', '/api/price'], ['Price history', '/api/chart'], ['DEX pools', '/api/markets?mint=' + SOL],
  ['Top tokens', '/api/overview'], ['Trending tokens', '/api/trending'], ['Whale activity', '/api/whales'], ['Community chat', '/api/chat'],
];

export default function StatusBoard() {
  const [results, setResults] = useState<Record<string, boolean>>({});
  usePolling(async () => {
    await Promise.all(checks.map(async ([name, url]) => {
      let ok = false;
      try { ok = (await fetch(url, { cache: 'no-store' })).ok; } catch {}
      setResults(current => ({ ...current, [name]: ok }));
    }));
  }, 60_000);
  return <table className="table"><thead><tr><th>Feature</th><th>Right now</th></tr></thead><tbody>
    {checks.map(([name]) => <tr key={name}><td data-label="Feature">{name}</td>
      <td data-label="Right now"><span className="status"><i className={'dot ' + (name in results ? results[name] ? 'ok' : 'bad' : '')} />{name in results ? results[name] ? 'Working' : 'Not responding' : 'Checking'}</span></td></tr>)}
  </tbody></table>;
}
