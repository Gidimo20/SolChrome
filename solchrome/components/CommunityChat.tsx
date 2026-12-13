'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import ChatSignIn from './ChatSignIn';
import Icon from './Icon';
import { usePolling } from '@/hooks/usePolling';

type Reaction = 'like' | 'dislike';
type Message = { id: string; author_name: string; content: string; created_at: string; reactions: { like: number; dislike: number } };

// Remembered here because the server only shares totals, never who voted.
const VOTES = 'solchrome-chat-votes', REPORTS = 'solchrome-chat-reports';
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }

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
  const [votes, setVotes] = useState<Record<string, Reaction | undefined>>({});
  const [reports, setReports] = useState<Record<string, 'sending' | 'done'>>({});
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  // What the server has, what is shown, and the latest press on each message.
  const saved = useRef<Record<string, Reaction | undefined>>({});
  const shown = useRef<Record<string, Reaction | undefined>>({});
  const presses = useRef({ total: 0, waiting: 0, last: {} as Record<string, number>, queue: Promise.resolve() });
  const [sending, setSending] = useState(false);
  // Kept until a send succeeds, so pressing Post again cannot create a duplicate.
  const pendingId = useRef('');
  const [session, setSession] = useState<{ required: boolean; signedIn: boolean; email?: string }>({ required: false, signedIn: false });
  const canWrite = !session.required || session.signedIn;

  async function loadSession() {
    try { setSession(await (await fetch('/api/chat/auth', { cache: 'no-store' })).json()); } catch {}
  }
  useEffect(() => {
    loadSession();
    saved.current = read(VOTES, {});
    shown.current = { ...saved.current };
    setVotes(shown.current);
    setReports(read(REPORTS, {}));
  }, []);

  async function load() {
    const at = presses.current.total;
    try {
      const response = await fetch('/api/chat', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      // Totals read before a press was saved would undo it on screen.
      if (presses.current.waiting || presses.current.total !== at) return;
      setMessages(data.messages || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chat unavailable.'); }
  }
  usePolling(load, 10_000);

  async function act(task: () => Promise<void>) {
    setError('');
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

  function show(id: string, next: Reaction | undefined) {
    const before = shown.current[id];
    if (before === next) return;
    shown.current = { ...shown.current, [id]: next };
    setVotes(shown.current);
    setMessages(list => list && list.map(message => {
      if (message.id !== id) return message;
      const reactions = { ...message.reactions };
      if (before) reactions[before] = Math.max(0, reactions[before] - 1);
      if (next) reactions[next] += 1;
      return { ...message, reactions };
    }));
  }

  // Shows the press at once, then saves it. Quick presses are saved in order, and only the last one is sent.
  function react(id: string, pressed: Reaction) {
    const next = shown.current[id] === pressed ? undefined : pressed;
    const state = presses.current;
    const turn = ++state.total;
    state.last[id] = turn;
    state.waiting += 1;
    setProblem(null);
    show(id, next);
    state.queue = state.queue.then(async () => {
      if (state.last[id] === turn) {
        try {
          await post('/api/chat/reaction', { messageId: id, reaction: next || 'none', userKey: userKey() });
          saved.current = { ...saved.current, [id]: next };
          write(VOTES, saved.current);
        } catch (cause) {
          if (state.last[id] === turn) {
            show(id, saved.current[id]);
            setProblem({ id, text: cause instanceof Error ? cause.message : 'Could not save that.' });
          }
        }
      }
      state.waiting -= 1;
      if (!state.waiting) await load();
    });
  }

  async function report(id: string) {
    setProblem(null);
    setReports(current => ({ ...current, [id]: 'sending' }));
    try {
      await post('/api/chat/report', { messageId: id });
      write(REPORTS, { ...read(REPORTS, {}), [id]: 'done' });
      setReports(current => ({ ...current, [id]: 'done' }));
    } catch (cause) {
      setReports(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
      setProblem({ id, text: cause instanceof Error ? cause.message : 'Could not send the report.' });
    }
  }

  return <section className="panel">
    <div className="panel-head"><div><h2>Market chat</h2><p>{session.required ? 'Anyone can read. Signing in lets you post, and keeps your name yours.' : 'Anyone can post and names are not verified.'} Never share keys or seed phrases.</p></div></div>
    {error && <p className="error">{error}</p>}
    <div className="chat-list" aria-live="polite">
      {messages?.map(message => <article className="chat-message" key={message.id}>
        <div className="row between"><strong>{message.author_name}</strong><time className="small muted">{new Date(message.created_at).toLocaleString()}</time></div>
        <div>{message.content}</div>
        <div className="row">
          <button type="button" className="btn sm up" aria-pressed={votes[message.id] === 'like'} onClick={() => react(message.id, 'like')}><Icon name="like" size={15} />Like {message.reactions?.like || 0}</button>
          <button type="button" className="btn sm down" aria-pressed={votes[message.id] === 'dislike'} onClick={() => react(message.id, 'dislike')}><Icon name="dislike" size={15} />Dislike {message.reactions?.dislike || 0}</button>
          <button type="button" className="btn sm warn" disabled={Boolean(reports[message.id])} onClick={() => report(message.id)}><Icon name="flag" size={15} />{reports[message.id] === 'done' ? 'Reported' : reports[message.id] ? 'Reporting…' : 'Report'}</button>
        </div>
        {reports[message.id] === 'done' && <p className="small muted" role="status">Thanks. A message is hidden after three reports.</p>}
        {problem?.id === message.id && <p className="error" role="alert">{problem.text}</p>}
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
