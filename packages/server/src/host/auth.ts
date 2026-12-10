import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { HostSession, SettingsStore } from '@wb/core';

const scryptAsync = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );

const N = 16_384;
const R = 8;
const P = 1;
const KEYLEN = 32;

/** `scrypt$N$r$p$salt$hash`, all numbers decimal and the bytes base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const parts = stored?.split('$') ?? [];
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = parts.slice(1, 4).map(Number) as [number, number, number];
  const salt = Buffer.from(parts[4]!, 'base64');
  const expected = Buffer.from(parts[5]!, 'base64');
  const key = await scryptAsync(password, salt, expected.length, { N: n, r, p, maxmem: 64 << 20 });
  return timingSafeEqual(key, expected);
}

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_DAYS = 30;
const MAX_SESSIONS = 50;
/** How often a session's "last seen" is written to disk (it is kept in memory between). */
const SEEN_WRITE_EVERY = 10 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Signed-in browsers. Each holds a random cookie; settings.json keeps only its SHA-256, so a
 * copy of the settings can't be used to sign in.
 */
export class SessionStore {
  private seen = new Map<string, number>();

  constructor(private readonly settings: SettingsStore) {}

  list(): HostSession[] {
    return this.live().map((s) => {
      const seen = this.seen.get(s.id);
      return seen && seen > Date.parse(s.lastSeen)
        ? { ...s, lastSeen: new Date(seen).toISOString() }
        : s;
    });
  }

  create(label: string): string {
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    const session: HostSession = {
      id: hashToken(token),
      label,
      created: now.toISOString(),
      lastSeen: now.toISOString(),
      expires: new Date(now.getTime() + SESSION_DAYS * DAY).toISOString(),
    };
    this.settings.update((s) => {
      s.host.sessions = [session, ...this.prune(s.host.sessions)].slice(0, MAX_SESSIONS);
    });
    return token;
  }

  /** The session a cookie belongs to, if it is still valid. */
  verify(token: string | undefined): HostSession | null {
    if (!token) return null;
    const id = hashToken(token);
    const session = this.live().find((s) => s.id === id);
    if (!session) return null;
    const now = Date.now();
    this.seen.set(id, now);
    if (now - Date.parse(session.lastSeen) > SEEN_WRITE_EVERY) {
      this.settings.update((s) => {
        const found = s.host.sessions.find((x) => x.id === id);
        if (found) found.lastSeen = new Date(now).toISOString();
      });
    }
    return session;
  }

  revoke(id: string) {
    this.seen.delete(id);
    this.settings.update((s) => {
      s.host.sessions = s.host.sessions.filter((x) => x.id !== id);
    });
  }

  revokeToken(token: string) {
    this.revoke(hashToken(token));
  }

  revokeAll() {
    this.seen.clear();
    this.settings.update((s) => {
      s.host.sessions = [];
    });
  }

  private live() {
    return this.prune(this.settings.get().host.sessions);
  }

  private prune(sessions: HostSession[]) {
    const now = Date.now();
    return sessions.filter((s) => Date.parse(s.expires) > now);
  }
}

/**
 * Slows down password guessing: after a few wrong passwords from one address, each further
 * try waits longer (up to 15 minutes). A right password clears it.
 */
export class LoginThrottle {
  private fails = new Map<string, { count: number; until: number }>();
  private static readonly FREE = 5;
  private static readonly MAX_WAIT = 15 * 60 * 1000;

  /** Milliseconds this address must still wait, or 0. */
  wait(ip: string): number {
    const f = this.fails.get(ip);
    return f ? Math.max(0, f.until - Date.now()) : 0;
  }

  fail(ip: string) {
    const count = (this.fails.get(ip)?.count ?? 0) + 1;
    const over = count - LoginThrottle.FREE;
    const delay = over > 0 ? Math.min(LoginThrottle.MAX_WAIT, 1000 * 2 ** (over - 1)) : 0;
    this.fails.set(ip, { count, until: Date.now() + delay });
    if (this.fails.size > 10_000) this.fails.clear(); // never grow without bound
  }

  succeed(ip: string) {
    this.fails.delete(ip);
  }
}

export const SESSION_COOKIE = 'ms_session';

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

export function sessionCookie(token: string, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

export function clearedSessionCookie(secure: boolean): string {
  return [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}
