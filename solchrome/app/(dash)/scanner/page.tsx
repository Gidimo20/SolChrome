import Scanner from '@/components/Scanner';

export const metadata = { title: 'Token scanner' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Token scanner</h1><p>Check a token before you touch it.</p></div>
    <Scanner />
  </>;
}
