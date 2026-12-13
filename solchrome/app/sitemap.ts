import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/app', '/arbitrage', '/markets', '/whales', '/scanner', '/community', '/docs', '/status', '/terms', '/privacy', '/risk']
    .map(path => ({ url: 'https://solchrome.vercel.app' + path }));
}
