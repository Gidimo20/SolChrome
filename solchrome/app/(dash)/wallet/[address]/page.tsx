import { notFound } from 'next/navigation';
import WalletView from '@/components/WalletView';
import { isSolanaAddress } from '@/lib/solana';

export const metadata = { title: 'Wallet history', robots: { index: false } };

export default async function WalletPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();
  return <><div className="page-head"><h1>Wallet history</h1></div><WalletView key={address} address={address} /></>;
}
