'use client';
import { FormEvent, useState } from 'react';

export default function ChatSignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/chat/auth', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sent ? { action: 'verify', email, code } : { action: 'send', email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (sent) onDone(); else setSent(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign-in failed.'); }
    setBusy(false);
  }

  return <form onSubmit={submit} style={{ marginTop: 12 }}>
    <p className="muted">{sent ? 'Enter the code we emailed to ' + email + '.' : 'Sign in with your email to post. No password needed.'}</p>
    <div className="row" style={{ marginTop: 8 }}>
      {sent ? <input style={{ width: 160 }} aria-label="Sign-in code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} required />
        : <input style={{ width: 260 }} aria-label="Email address" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required />}
      <button className="btn primary" disabled={busy}>{busy ? 'Working…' : sent ? 'Sign in' : 'Email me a code'}</button>
      {sent && <button type="button" className="btn" onClick={() => { setSent(false); setCode(''); }}>Change email</button>}
    </div>
    {error && <p className="error">{error}</p>}
  </form>;
}
