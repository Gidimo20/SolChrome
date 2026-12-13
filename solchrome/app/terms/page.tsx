import Contact from '@/components/Contact';
import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'Terms of use' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>Terms of use</h1>
    <p className="warn">Draft. It needs review by a qualified professional before launch.</p>
    <h2>The service</h2>
    <p>SolChrome shows market information and estimates for research. It is not a broker, exchange or adviser, and it never holds funds or places trades.</p>
    <h2>No advice and no guarantee</h2>
    <p>Nothing here is financial, investment, legal or tax advice. Data comes from third parties and can be wrong, late or missing. The service is provided as it is, without warranty, and you are responsible for your own decisions.</p>
    <h2>Acceptable use</h2>
    <ul><li>Do not overload, scrape or try to break the service.</li><li>Do not post unlawful, abusive, misleading or spam content in chat.</li><li>Do not use chat to solicit keys, seed phrases or funds.</li></ul>
    <h2>Chat content</h2>
    <p>You are responsible for what you post. Messages may be hidden or removed. Names are not verified.</p>
    <h2>Contact</h2>
    <Contact />
    <h2>Changes</h2>
    <p>The service and these terms may change. Continuing to use SolChrome means you accept the current terms.</p>
  </article></SiteFrame>;
}
