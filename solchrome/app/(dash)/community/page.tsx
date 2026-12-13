import CommunityChat from '@/components/CommunityChat';

export const metadata = { title: 'Community' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Community</h1><p>Talk about the market.</p></div>
    <CommunityChat />
  </>;
}
