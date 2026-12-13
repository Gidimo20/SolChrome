import Link from 'next/link';
import SiteFrame from '@/components/SiteFrame';

export default function NotFound() {
  return <SiteFrame><section className="hero"><h1>Page not found</h1><p>That address does not exist, or the token mint is not valid.</p>
    <div className="row"><Link className="btn primary" href="/markets">Browse markets</Link><Link className="btn" href="/">Home</Link></div></section></SiteFrame>;
}
