import { NextRequest, NextResponse } from 'next/server';
import { auth, clearSession, readSession, saveSession, signInRequired } from '@/lib/auth';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!signInRequired()) return NextResponse.json({ required: false, signedIn: false });
  try {
    const session = await readSession(request);
    return saveSession(NextResponse.json({ required: true, signedIn: Boolean(session), email: session?.email }), session?.refreshed);
  } catch (error) {
    logError('chat-auth', error);
    return NextResponse.json({ required: true, signedIn: false });
  }
}

export async function POST(request: NextRequest) {
  if (!signInRequired()) return NextResponse.json({ error: 'Sign-in is not turned on.' }, { status: 404 });
  try {
    const body = await request.json();
    if (body.action === 'signout') return clearSession(NextResponse.json({ ok: true }));
    const email = String(body.email || '').trim().slice(0, 200);
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });

    if (body.action === 'send') {
      const response = await auth('otp', { email, create_user: true });
      if (response.status === 429) return NextResponse.json({ error: 'Too many emails requested. Try again later.' }, { status: 429 });
      if (!response.ok) throw new Error('Auth returned HTTP ' + response.status);
      return NextResponse.json({ ok: true });
    }
    const response = await auth('verify', { type: 'email', email, token: String(body.code || '').trim() });
    if (!response.ok) return NextResponse.json({ error: 'That code is wrong or has expired.' }, { status: 400 });
    return saveSession(NextResponse.json({ ok: true }), await response.json());
  } catch (error) {
    logError('chat-auth', error);
    return NextResponse.json({ error: 'Sign-in is unavailable right now.' }, { status: 502 });
  }
}
