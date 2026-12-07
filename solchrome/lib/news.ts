export type NewsItem = {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
};

function htmlText(value: string) {
  return value.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").trim();
}

export async function getMarketNews(): Promise<NewsItem[]> {
  const news: NewsItem[] = [];
  const key = process.env.COINGECKO_PRO_API_KEY;
  const cgHeaders: Record<string, string> = { accept: 'application/json' };
  if (key) cgHeaders['x-cg-pro-api-key'] = key;
  const cgBase = key ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';

  try {
    const response = await fetch(cgBase + '/search/trending', {
      headers: cgHeaders, next: { revalidate: 1800 }, signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      const data = await response.json();
      for (const entry of (data.coins || []).slice(0, 5)) {
        const item = entry.item;
        if (!item?.name) continue;
        news.push({
          title: `${item.name} (${String(item.symbol || '').toUpperCase()}) is trending on CoinGecko`,
          source: 'CoinGecko',
          url: 'https://www.coingecko.com/en/coins/' + (item.id || ''),
          publishedAt: new Date().toISOString(),
        });
      }
    }
  } catch {}

  const feeds = [
    { url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', source: 'CoinDesk' },
    { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph' },
  ];
  await Promise.all(feeds.map(async feed => {
    try {
      const response = await fetch(feed.url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) return;
      const xml = await response.text();
      const items = xml.match(/<item[\s\S]*?<\/item>/gi)?.slice(0, 4) || [];
      for (const item of items) {
        const title = item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
        const link = item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1];
        const date = item.match(/<(?:pubDate|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|dc:date)>/i)?.[1];
        if (!title) continue;
        news.push({
          title: htmlText(title),
          source: feed.source,
          url: htmlText(link || ''),
          publishedAt: date ? htmlText(date) : new Date().toISOString(),
        });
      }
    } catch {}
  }));

  const seen = new Set<string>();
  return news.filter(item => {
    const key = item.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);
}
