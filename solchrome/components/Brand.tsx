import Link from 'next/link';

export default function Brand() {
  return <Link className="brand" href="/"><img className="brand-mark" src="/logo.svg" alt="" width={36} height={36} /><span>sol<em>chrome</em></span></Link>;
}
