'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import ChatSignIn from './ChatSignIn';
import Icon from './Icon';
import { usePolling } from '@/hooks/usePolling';

type Message = { id: string; author_name: string; content: string; created_at: string; reactions: { like: number; dislike: number } };

function userKey() {
  let value = localStorage.getItem('solchrome-chat-user');
  if (!value) { value = crypto.randomUUID(); localStorage.setItem('solchrome-chat-user', value); }
  return value;
}

async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
}

export default function CommunityChat() {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  // Kept until a send succeeds, so pressing Post again cannot create a duplicate.
  const pendingId = useRef('');
  const [session, setSession] = useState<{ required: boolean; signedIn: boolean; email?: string }>({ required: false, signedIn: false });
  const canWrite = !session.required || session.signedIn;

  async function loadSession() {
    try { setSession(await (await fetch('/api/chat/auth', { cache: 'no-store' })).json()); } catch {}
  }
  useEffect(() => { loadSession(); }, []);

  async function load() {
    try {
      const response = await fetch('/api/chat', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessages(data.messages || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chat unavailable.'); }
  }
  usePolling(load, 10_000);

  async function act(task: () => Promise<void>) {
    setError(''); setNotice('');
    try { await task(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Request failed.'); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    pendingId.current ||= crypto.randomUUID();
    await act(async () => {
      await post('/api/chat', { id: pendingId.current, authorName: name.trim() || 'Guest', content });
      pendingId.current = '';
      setContent('');
      await load();
    });
    setSending(false);
  }

  const react = (messageId: string, reaction: 'like' | 'dislike') => act(async () => { await post('/api/chat/reaction', { messageId, reaction, userKey: userKey() }); await load(); });
  const report = (messageId: string) => act(async () => { await post('/api/chat/report', { messageId }); setNotice('Thanks, the message was reported.'); });

  return <section className="panel">
    <div className="panel-head"><div><h2>Market chat</h2><p>{session.required ? 'Anyone can read. Signing in lets you post, and keeps your name yours.' : 'Anyone can post and names are not verified.'} Never share keys or seed phrases.</p></div></div>
    {error && <p className="error">{error}</p>}
    {notice && <p className="up" role="status">{notice}</p>}
    <div className="chat-list" aria-live="polite">
      {messages?.map(message => <article className="chat-message" key={message.id}>
        <div className="row between"><strong>{message.author_name}</strong><time className="small muted">{new Date(message.created_at).toLocaleString()}</time></div>
        <div>{message.content}</div>
        <div className="row">
          <button type="button" className="btn sm up" onClick={() => react(message.id, 'like')}><Icon name="like" size={15} />Like {message.reactions?.like || 0}</button>
          <button type="button" className="btn sm down" onClick={() => react(message.id, 'dislike')}><Icon name="dislike" size={15} />Dislike {message.reactions?.dislike || 0}</button>
          <button type="button" className="btn sm warn" onClick={() => report(message.id)}><Icon name="flag" size={15} />Report</button>
        </div>
      </article>)}
      {!messages?.length && <div className="empty">{messages ? 'No messages yet.' : 'Loading…'}</div>}
    </div>
    {!canWrite ? <ChatSignIn onDone={loadSession} /> : <>
    <form className="chat-form" onSubmit={submit}>
      <input aria-label="Display name" value={name} onChange={event => setName(event.target.value)} placeholder="Display name" maxLength={40} />
      <textarea aria-label="Message" value={content} onChange={event => { setContent(event.target.value); pendingId.current = ''; }} placeholder="Share research or a trade idea" maxLength={500} required />
      <button className="btn primary" disabled={sending}>{sending ? 'Posting…' : 'Post'}</button>
    </form>
    {session.signedIn && <p className="small muted">Signed in as {session.email} <button type="button" className="btn sm" onClick={() => act(async () => { await post('/api/chat/auth', { action: 'signout' }); await loadSession(); })}>Sign out</button></p>}
    </>}
  </section>;
}
