'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { shortAddress } from '@/lib/format';
import { isSolanaAddress } from '@/lib/solana';

// View-only on purpose: the type lists no signing method, so nothing here can ask for a signature.
type Key = { toString(): string };
type Injected = { publicKey?: Key | null; connect: () => Promise<unknown>; disconnect?: () => Promise<unknown> };
type Wallets = { phantom?: { solana?: Injected }; solflare?: Injected & { isSolflare?: boolean }; backpack?: Injected & { solana?: Injected } };

const options: Array<{ name: string; site: string; find: (host: Wallets) => Injected | undefined }> = [
  { name: 'Phantom', site: 'https://phantom.com/download', find: host => host.phantom?.solana },
  { name: 'Solflare', site: 'https://solflare.com/download', find: host => host.solflare },
  { name: 'Backpack', site: 'https://backpack.app/download', find: host => host.backpack?.solana || host.backpack },
];
const provider = (name: string) => options.find(item => item.name === name)?.find(window as unknown as Wallets);

const STORE = 'solchrome-wallet';
type Connected = { address: string; wallet: string };
type State = { connected: Connected | null; connect: (wallet: string) => Promise<string>; disconnect: () => void };
const Context = createContext<State | null>(null);

export function useWallet() {
  const value = useContext(Context);
  if (!value) throw new Error('WalletProvider is missing.');
  return value;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [connected, setConnected] = useState<Connected | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (isSolanaAddress(saved?.address) && typeof saved.wallet === 'string') setConnected({ address: saved.address, wallet: saved.wallet });
    } catch {}
  }, []);

  async function connect(wallet: string) {
    const found = provider(wallet);
    if (!found) throw new Error(wallet + ' was not found in this browser.');
    let result: unknown;
    try { result = await found.connect(); } catch { throw new Error('The request was closed in ' + wallet + '.'); }
    // Some wallets return the key, others only set it on themselves.
    const address = ((result as { publicKey?: Key } | null)?.publicKey || found.publicKey)?.toString();
    if (!isSolanaAddress(address)) throw new Error(wallet + ' did not share an address.');
    const next = { address, wallet };
    setConnected(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
    return address;
  }

  function disconnect() {
    if (connected) provider(connected.wallet)?.disconnect?.().catch(() => {});
    setConnected(null);
    try { localStorage.removeItem(STORE); } catch {}
  }

  return <Context.Provider value={{ connected, connect, disconnect }}>{children}</Context.Provider>;
}

export function WalletButton() {
  const { connected, connect, disconnect } = useWallet();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [installed, setInstalled] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');

  function open() {
    // Wallet extensions can load after the page, so look when the list is opened.
    setInstalled(options.filter(item => item.find(window as unknown as Wallets)).map(item => item.name));
    setError(''); setBusy('');
    dialog.current?.showModal();
  }
  function show(address: string) { dialog.current?.close(); router.push('/wallet/' + address); }
  async function choose(name: string) {
    setBusy(name); setError('');
    try { show(await connect(name)); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not connect.'); }
    setBusy('');
  }

  return <>
    <button type="button" className={'btn sm wallet-btn' + (connected ? ' active' : '')} onClick={open} aria-label={connected ? 'Wallet ' + shortAddress(connected.address) : 'Connect wallet'}>
      <Icon name="wallet" size={16} /><span>{connected ? shortAddress(connected.address) : 'Connect wallet'}</span></button>
    <dialog ref={dialog} className="dialog" aria-labelledby="wallet-title" onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="dialog-body">
        <div className="row between"><h2 id="wallet-title">{connected ? 'Your wallet' : 'Connect a wallet'}</h2>
          <button type="button" className="btn icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="cross" /></button></div>
        {connected ? <>
          <p className="mono break">{connected.address}</p>
          <p className="muted small">Connected with {connected.wallet}, view only.</p>
          <div className="row" style={{ marginTop: 14 }}>
            <Link className="btn primary" href={'/wallet/' + connected.address} onClick={() => dialog.current?.close()}>Holdings and history</Link>
            <button type="button" className="btn" onClick={() => { disconnect(); dialog.current?.close(); }}>Disconnect</button>
          </div>
        </> : <>
          <p className="muted">View only. SolChrome reads your public address to show your holdings and history. It never asks you to sign or approve anything.</p>
          <div className="wallet-list">{options.map(item => installed.includes(item.name)
            ? <button type="button" className="btn" key={item.name} disabled={Boolean(busy)} onClick={() => choose(item.name)}>{item.name}<span className="muted small">{busy === item.name ? 'Waiting…' : 'Detected'}</span></button>
            : <a className="btn" key={item.name} href={item.site} target="_blank" rel="noreferrer">{item.name}<span className="muted small">Get it ↗</span></a>)}</div>
          {error && <p className="error" role="alert">{error}</p>}
          <form onSubmit={event => { event.preventDefault(); const address = typed.trim(); if (isSolanaAddress(address)) show(address); else setError('That is not a Solana address.'); }}>
            <label className="small muted" htmlFor="wallet-address">Or look up any address</label>
            <div className="row nowrap"><input id="wallet-address" value={typed} onChange={event => setTyped(event.target.value)} placeholder="Solana wallet address" autoComplete="off" spellCheck={false} /><button className="btn">View</button></div>
          </form>
        </>}
      </div>
    </dialog>
  </>;
}
