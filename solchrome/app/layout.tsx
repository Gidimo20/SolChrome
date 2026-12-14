import type { Metadata, Viewport } from 'next';
import './globals.css';
import { WalletProvider } from '@/components/Wallet';

const title = 'SolChrome — Solana market intelligence';
const description = 'Compare prices across Solana DEXs, follow large trades and check token risks. Trades only when you approve them in your wallet.';

export const metadata: Metadata = {
  metadataBase: new URL('https://solchrome.vercel.app'),
  title: { default: title, template: '%s · SolChrome' },
  description,
  openGraph: { title, description, siteName: 'SolChrome', type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Applied before the first paint so light-mode visitors do not see a dark flash.
const themeScript = "try{var t=localStorage.getItem('solchrome-theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=t}catch(e){}";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body><WalletProvider>{children}</WalletProvider></body>
  </html>;
}
