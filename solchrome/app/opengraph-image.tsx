import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'SolChrome: Solana market intelligence';

export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 90, background: '#080b0e', color: '#edf4f1' }}>
      <div style={{ display: 'flex', fontSize: 40, color: '#a8f36a' }}>SolChrome</div>
      <div style={{ display: 'flex', fontSize: 84, marginTop: 20 }}>See the spread. Know the catch.</div>
      <div style={{ display: 'flex', fontSize: 34, marginTop: 30, color: '#9dadb4' }}>Solana prices, large trades and token risks.</div>
    </div>,
    size,
  );
}
