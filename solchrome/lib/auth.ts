// Email-code sign-in for chat, through Supabase Auth. Tokens stay in HttpOnly cookies.
import { NextRequest, NextResponse } from 'next/server';

export const signInRequired = () => process.env.CHAT_REQUIRE_SIGN_IN?.trim() === 'true';

export type Session = { userId: string; email: string; accessToken: string; refreshed?: { access_token: string; refresh_token: string } };
const ACCESS = 'sc_access', REFRESH = 'sc_refresh';

export function auth(path: string, body?: unknown, token?: string) {
  const url = process.env.SUPABASE_URL!.replace(/\/$/, '');
  const key = process.env.SUPABASE_ANON_KEY!;
  return fetch(url + '/auth/v1/' + path, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { apikey: key, Authorization: 'Bearer ' + (token || key), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function userFor(token: string) {
  const response = await auth('user', undefined, token);
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? { userId: String(user.id), email: String(user.email || '') } : null;
}

export async function readSession(request: NextRequest): Promise<Session | null> {
  const accessToken = request.cookies.get(ACCESS)?.value;
  if (accessToken) {
    const user = await userFor(accessToken);
    if (user) return { ...user, accessToken };
  }
  const refreshToken = request.cookies.get(REFRESH)?.value;
  if (!refreshToken) return null;
  const response = await auth('token?grant_type=refresh_token', { refresh_token: refreshToken });
  if (!response.ok) return null;
  const tokens = await response.json();
  const user = await userFor(tokens.access_token);
  return user ? { ...user, accessToken: tokens.access_token, refreshed: tokens } : null;
}

export function saveSession(response: NextResponse, tokens?: { access_token: string; refresh_token: string }) {
  if (!tokens) return response;
  const options = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/api/chat' };
  response.cookies.set(ACCESS, tokens.access_token, { ...options, maxAge: 3600 });
  response.cookies.set(REFRESH, tokens.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
  return response;
}

// Runs a chat write for the signed-in person, if sign-in is on. Renewed tokens are saved even when
// the write fails: the old ones no longer work, so losing the new ones would sign the person out.
export async function withSession(
  request: NextRequest, action: string,
  write: (session: Session | null) => Promise<NextResponse>, failed: (error: unknown) => NextResponse,
) {
  let session: Session | null = null;
  try {
    if (signInRequired()) {
      session = await readSession(request);
      if (!session) return NextResponse.json({ error: 'Sign in to ' + action + '.' }, { status: 401 });
    }
    return saveSession(await write(session), session?.refreshed);
  } catch (error) {
    return saveSession(failed(error), session?.refreshed);
  }
}

export function clearSession(response: NextResponse) {
  for (const name of [ACCESS, REFRESH]) response.cookies.set(name, '', { path: '/api/chat', maxAge: 0 });
  return response;
}
