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
        {messages.map(message => (
          <article className={`chat-message ${message.author_role === 'news_bot' ? 'bot-message' : ''}`} key={message.id}>
            <div className="chat-message-head">
              <strong>{message.author_name}</strong>
              {message.author_role === 'news_bot' && <span>NEWS BOT</span>}
              <time>{new Date(message.created_at).toLocaleString()}</time>
            </div>
            {(message.tags?.length || 0) > 0 && (
              <div className="chat-tags">{(message.tags || []).map(tag => <span key={tag}>#{tag}</span>)}</div>
            )}
            <div className="whitespace-pre-line">
              {message.content
                .replaceAll('\\n', '\n')
                .replaceAll('https://www.coingecko.com/en/coins/', '')
                .replaceAll(' (CoinGecko)', '')}
            </div>
            <div className="chat-actions">
              <button onClick={() => react(message.id, 'like')} aria-label="Like message">▲ {message.reactions?.like || 0}</button>
              <button onClick={() => react(message.id, 'dislike')} aria-label="Dislike message">▼ {message.reactions?.dislike || 0}</button>
            </div>
          </article>
        ))}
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
