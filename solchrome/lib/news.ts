import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export type NewsItem = {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
};

function htmlText(value: string) {
  return value
    .replace(/<!\\[CDATA\\[|\\]\\]>/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .trim();
}

export async function getMarketNews(): Promise<NewsItem[]> {
  const news: NewsItem[] = [];

  try {
    const response = await fetch(coinGeckoUrl('/search/trending'), {
      headers: coinGeckoHeaders(),
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      const data = await response.json();
      for (const entry of (data.coins || []).slice(0, 5)) {
        const item = entry.item;
        if (!item?.name) continue;
        news.push({
          title: `${item.name} (${String(item.symbol || '').toUpperCase()}) is trending on CoinGecko`,
          source: 'CoinGecko',
          url: item.id ? 'https://www.coingecko.com/en/coins/' + encodeURIComponent(item.id) : 'https://www.coingecko.com/',
          publishedAt: new Date().toISOString(),
        });
      }
    }
  } catch {
    // RSS headlines remain available when the CoinGecko trending request is unavailable.
  }

  const feeds = [
    { url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', source: 'CoinDesk' },
    { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph' },
  ];

  await Promise.all(feeds.map(async feed => {
    try {
      const response = await fetch(feed.url, {
        next: { revalidate: 1800 },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return;
      const xml = await response.text();
      const items = xml.match(/<item[\\s\\S]*?<\\/item>/gi)?.slice(0, 4) || [];
      for (const item of items) {
        const title = item.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1];
        const link = item.match(/<link[^>]*>([\\s\\S]*?)<\\/link>/i)?.[1];
        const date = item.match(/<(?:pubDate|dc:date)[^>]*>([\\s\\S]*?)<\\/(?:pubDate|dc:date)>/i)?.[1];
        if (!title) continue;
        news.push({
          title: htmlText(title),
          source: feed.source,
          url: htmlText(link || ''),
          publishedAt: date ? htmlText(date) : new Date().toISOString(),
        });
      }
    } catch {
      // One unavailable RSS source should not suppress the other source.
    }
  }));

  const seen = new Set<string>();
  return news.filter(item => {
    const key = item.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);
}
