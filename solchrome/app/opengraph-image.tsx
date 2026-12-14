import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'SolChrome: Solana market intelligence';

export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 90, background: 'linear-gradient(120deg, #2a1670, #0a0914 55%, #0b4f4a)', color: '#f2f1fb' }}>
      <div style={{ display: 'flex', fontSize: 40, color: '#b79cff' }}>SolChrome</div>
      <div style={{ display: 'flex', fontSize: 84, marginTop: 20 }}>See the spread. Know the catch.</div>
      <div style={{ display: 'flex', fontSize: 34, marginTop: 30, color: '#c4c1e0' }}>Solana prices, large trades and token risks.</div>
    </div>,
    size,
  );
}
