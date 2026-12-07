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
  source: string;
  url: string;
};

function parseBotBriefing(content: string): BotHeadline[] | null {
  const lines = content.replaceAll('\\n', '\n').trim().split('\n').map(line => line.trim()).filter(Boolean);
  if (!/^30-minute market briefing:$/i.test(lines[0] || '')) return null;

  const headlines: BotHeadline[] = [];
  for (const line of lines.slice(1)) {
    const match = line.replace(/^\d+\.\s*/, '').match(/^(.*?)\s+—\s+(https?:\/\/\S+)\s+\(([^()]*)\)$/);
    if (!match) return null;
    headlines.push({ title: match[1], url: match[2], source: match[3] });
  }
  return headlines.length ? headlines : null;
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
                <div className="my-3">
                  <div className="mb-2 flex items-center justify-between">
                    <strong className="text-[10px] uppercase tracking-[1px] text-[#c5d6c6]">Market briefing</strong>
                    <span className="font-mono text-[8px] text-[#819087]">{briefing.length} updates</span>
                  </div>
                  <div className="grid gap-2">
                    {briefing.map((headline, index) => (
                      <div className="grid grid-cols-[24px_minmax(0,1fr)] gap-2.5 rounded-md border border-[#27342a] bg-[#0b120e] p-2.5" key={`${headline.source}-${headline.title}-${index}`}>
                        <span className="pt-0.5 font-mono text-[9px] text-[#a8f36a]">{String(index + 1).padStart(2, '0')}</span>
                        <div className="min-w-0">
                          <div className="break-words text-[11px] leading-5 text-[#e2ebe4]">{headline.title}</div>
                          <div className="mt-2 flex items-center justify-between gap-3">
                            <span className="text-[9px] text-[#819087]">{headline.source}</span>
                            <a className="whitespace-nowrap font-mono text-[9px] text-[#a8f36a] hover:underline" href={headline.url} target="_blank" rel="noreferrer">
                              Read source <span aria-hidden="true">↗</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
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
