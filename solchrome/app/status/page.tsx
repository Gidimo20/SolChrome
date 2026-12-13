import SiteFrame from '@/components/SiteFrame';
import StatusBoard from '@/components/StatusBoard';

export const metadata = { title: 'Status' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>Status</h1><p className="muted">Checked from your browser just now.</p>
    <StatusBoard />
  </article></SiteFrame>;
}
