'use client';

import { FormEvent, useEffect, useState } from 'react';

type ChatMessage = {
  id: string;
  author_name: string;
  author_role: 'member' | 'news_bot' | string;
  content: string;
  tags?: string[];
  created_at: string;
  reactions: { like: number; dislike: number };
};

type BotHeadline = {
  title: string;
  source?: string;
  url?: string;
};

type BotBriefing = {
  tone: 'bullish' | 'bearish' | 'neutral';
  trending: BotHeadline[];
  headlines: BotHeadline[];
};

function parseBotBriefing(content: string): BotBriefing | null {
  const lines = content.replaceAll('\\n', '\n').trim().split('\n').map(line => line.trim()).filter(Boolean);
  const header = lines[0]?.match(/^([🟢🔴⚪]) 30-Minute Market Briefing$/);
  if (header) {
    const briefing: BotBriefing = {
      tone: header[1] === '🟢' ? 'bullish' : header[1] === '🔴' ? 'bearish' : 'neutral',
      trending: [],
      headlines: [],
    };
    let section: 'trending' | 'headlines' | null = null;

    for (const line of lines.slice(1)) {
      if (line === '🔥 Trending on CoinGecko:') {
        section = 'trending';
        continue;
      }
      if (line === '📰 Top News:') {
        section = 'headlines';
        continue;
      }
      if (section === 'trending') {
        const match = line.match(/^\d+\.\s+(.*?)(?:\s+—\s+(https?:\/\/\S+))?$/);
        if (!match) return null;
        briefing.trending.push({ title: match[1], url: match[2], source: 'CoinGecko' });
      } else if (section === 'headlines') {
        const match = line.match(/^•\s+(.*?)(?:\s+—\s+(https?:\/\/\S+)\s+\(([^()]*)\))?$/);
        if (!match) return null;
        briefing.headlines.push({ title: match[1], url: match[2], source: match[3] });
      } else {
        return null;
      }
    }
    return briefing;
  }

  if (!/^30-minute market briefing:$/i.test(lines[0] || '')) return null;
  const legacyBriefing: BotBriefing = { tone: 'neutral', trending: [], headlines: [] };
  for (const line of lines.slice(1)) {
    const match = line.replace(/^\d+\.\s*/, '').match(/^(.*?)\s+—\s+(https?:\/\/\S+)\s+\(([^()]*)\)$/);
    if (!match) return null;
    const headline = { title: match[1], url: match[2], source: match[3] };
    if (headline.source === 'CoinGecko') {
      headline.title = headline.title.replace(/ is trending on CoinGecko$/i, '');
      legacyBriefing.trending.push(headline);
    } else {
      legacyBriefing.headlines.push(headline);
    }
  }
  return legacyBriefing.trending.length || legacyBriefing.headlines.length ? legacyBriefing : null;
}

function userKey() {
  const key = 'solchrome-chat-user';
  let value = sessionStorage.getItem(key);
  if (!value) {
    value = crypto.randomUUID();
    sessionStorage.setItem(key, value);
  }
  return value;
}

export default function CommunityChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [authorName, setAuthorName] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function loadMessages() {
    try {
      const response = await fetch('/api/chat', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Chat unavailable');
      setMessages(data.messages || []);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chat unavailable');
    }
  }

  useEffect(() => {
    loadMessages();
    fetch('/api/chat/news', { method: 'POST' }).catch(() => {});
    const messageTimer = setInterval(loadMessages, 5000);
    const newsTimer = setInterval(() => fetch('/api/chat/news', { method: 'POST' }).catch(() => {}), 30 * 60 * 1000);
    return () => {
      clearInterval(messageTimer);
      clearInterval(newsTimer);
    };
  }, []);

  async function submitMessage(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorName: authorName.trim() || 'Guest', content }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not send message');
      setContent('');
      await loadMessages();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send message');
    } finally {
      setLoading(false);
    }
  }

  async function react(messageId: string, reaction: 'like' | 'dislike') {
    try {
      await fetch('/api/chat/reaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, reaction, userKey: userKey() }),
      });
      await loadMessages();
    } catch {
      setError('Could not save reaction.');
    }
  }

  return (
    <section className="panel community-chat" id="chat">
      <div className="panel-head">
        <div>
          <div className="eyebrow">COMMUNITY + NEWS BOT</div>
          <h2>SolChrome market chat</h2>
          <p>CoinGecko and RSS market headlines are posted every 30 minutes. Use #tags to label messages.</p>
        </div>
        <span className="chart-source">LIVE CHAT</span>
      </div>
      {error && <p className="error-text">{error}</p>}
      <div className="chat-messages" aria-live="polite">
        {messages.map(message => {
          const briefing = message.author_role === 'news_bot' ? parseBotBriefing(message.content) : null;
          return (
            <article className={`chat-message ${message.author_role === 'news_bot' ? 'bot-message' : ''}`} key={message.id}>
              <div className="chat-message-head">
                <strong>{message.author_name}</strong>
                {message.author_role === 'news_bot' && <span>NEWS BOT</span>}
                <time>{new Date(message.created_at).toLocaleString()}</time>
              </div>
              {(message.tags?.length || 0) > 0 && !briefing && (
                <div className="chat-tags">{(message.tags || []).map(tag => <span key={tag}>#{tag}</span>)}</div>
              )}
              {briefing ? (
                <div className="my-3 space-y-3">
                  <div className="font-semibold text-[12px] text-[#e2ebe4]">
                    <span role="img" aria-label={`${briefing.tone} market tone`}>
                      {briefing.tone === 'bullish' ? '🟢' : briefing.tone === 'bearish' ? '🔴' : '⚪'}
                    </span>{' '}
                    30-Minute Market Briefing
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-[#d7e2da]">🔥 Trending on CoinGecko:</div>
                    {briefing.trending.length ? (
                      <ol className="list-inside list-decimal space-y-0.5 pl-1 text-[11px] leading-5 text-[#bdc8c1]">
                        {briefing.trending.map((item, index) => (
                          <li key={`${item.title}-${index}`}>
                            {item.url ? <a className="hover:text-[#a8f36a] hover:underline" href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
                          </li>
                        ))}
                      </ol>
                    ) : <div className="pl-1 text-[10px] text-[#819087]">No trending assets available.</div>}
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-[#d7e2da]">📰 Top News:</div>
                    {briefing.headlines.length ? (
                      <ul className="space-y-1 pl-1 text-[11px] leading-5 text-[#bdc8c1]">
                        {briefing.headlines.map((item, index) => (
                          <li className="break-words" key={`${item.source}-${item.title}-${index}`}>
                            <span aria-hidden="true">• </span>
                            {item.url ? <a className="hover:text-[#a8f36a] hover:underline" href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
                            {item.source && <span className="ml-1 text-[9px] text-[#819087]">({item.source})</span>}
                          </li>
                        ))}
                      </ul>
                    ) : <div className="pl-1 text-[10px] text-[#819087]">No headlines available.</div>}
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-line">
                  {message.content.replaceAll('\\n', '\n')}
                </div>
              )}
              <div className="chat-actions">
                <button onClick={() => react(message.id, 'like')} aria-label="Like message">▲ {message.reactions?.like || 0}</button>
                <button onClick={() => react(message.id, 'dislike')} aria-label="Dislike message">▼ {message.reactions?.dislike || 0}</button>
              </div>
            </article>
          );
        })}
        {!messages.length && !error && <p className="empty-copy">No shared messages yet.</p>}
      </div>
      <form className="chat-compose" onSubmit={submitMessage}>
        <input aria-label="Display name" value={authorName} onChange={event => setAuthorName(event.target.value)} placeholder="Display name" maxLength={40}/>
        <textarea aria-label="Chat message" value={content} onChange={event => setContent(event.target.value)} placeholder="Share a market update or tag with #solana" maxLength={500} required/>
        <button disabled={loading}>{loading ? 'Posting…' : 'Post message'}</button>
      </form>
    </section>
  );
}
