import Contact from '@/components/Contact';
import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'Privacy' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>Privacy</h1>
    <p className="warn">Draft. It needs review by a qualified professional before launch.</p>
    <h2>What we store</h2>
    <p>Chat messages and the display name you type, plus reactions tied to a random ID kept in your browser. If you report a message without signing in, we store a scrambled form of your IP address, so one person cannot report it several times. Do not put personal information in chat: it is public.</p>
    <h2>Signing in</h2>
    <p>If chat sign-in is on, your email address is stored by our database provider and a sign-in cookie is set. Your email is never shown to others.</p>
    <h2>Telegram alerts</h2>
    <p>If you turn them on, we store your Telegram chat ID, watchlist and alert settings. Send /stop to the bot to delete them.</p>
    <h2>Connecting a wallet</h2>
    <p>This is optional. We receive your public address, never your keys. You are asked to sign only if you press “Make this trade”; your address is then sent to our server and to Jupiter to prepare the transaction. The address is kept in your browser until you disconnect. Opening your wallet page sends it to our server to look up balances and history, and it can appear in our hosting provider’s request logs.</p>
    <h2>What stays in your browser</h2>
    <p>Your theme, watchlist, connected wallet address, chat ID, and the chat messages you reacted to or reported are kept in local storage. Clearing your browser data removes them.</p>
    <h2>Technical data</h2>
    <p>Your IP address is kept for about a minute to limit request rates, in server memory or, in a scrambled form, in our Supabase database, where an expired entry may stay until the next visitor arrives. Our hosting provider keeps its own request logs. There are no advertising or analytics trackers in the app.</p>
    <h2>Other services</h2>
    <p>Market data providers are contacted by our server. When you open a wallet page, that wallet address is sent to Helius or a public Solana server. Your browser loads fonts from Google and token images from data providers, so those services can see your IP address.</p>
    <h2>Removal requests</h2>
    <Contact />
  </article></SiteFrame>;
}
