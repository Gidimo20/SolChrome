import Link from 'next/link';

export default function Brand() {
  return <Link className="brand" href="/"><span className="brand-mark">S</span><span>sol<em>chrome</em></span></Link>;
}
