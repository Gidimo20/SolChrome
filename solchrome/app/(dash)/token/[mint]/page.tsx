import { notFound } from 'next/navigation';
import Attribution from '@/components/Attribution';
import TokenView from '@/components/TokenView';
import { isSolanaAddress } from '@/lib/solana';

export async function generateMetadata({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  return { title: 'Token ' + mint.slice(0, 5) + '…' };
}

export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isSolanaAddress(mint)) notFound();
  return <><TokenView key={mint} mint={mint} /><Attribution /></>;
}
