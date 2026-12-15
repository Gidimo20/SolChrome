import { notFound } from 'next/navigation';
import Attribution from '@/components/Attribution';
import Holdings from '@/components/Holdings';
import WalletView from '@/components/WalletView';
import { isSolanaAddress } from '@/lib/solana';

export const metadata = { title: 'Wallet', robots: { index: false } };

export default async function WalletPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();
  return <><div className="page-head"><h1>Wallet</h1><p className="mono break">{address}</p></div><div className="stack"><Holdings key={'holdings-' + address} address={address} /><WalletView key={address} address={address} /></div><Attribution /></>;
}
