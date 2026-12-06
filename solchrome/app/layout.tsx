import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SolChrome — Solana Market Intelligence',
  description: 'Compare Solana DEX prices, inspect spreads and follow large wallet activity.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
