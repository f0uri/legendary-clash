import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { PlayerPublic } from '@legendary/contracts';
import type { AppEnv, AuthUser, Env } from './types.js';
import { AppError } from './errors.js';
import { nowIso, randomId, randomToken, sha256 } from './db.js';

export const SESSION_COOKIE = 'lc_session';
export const CSRF_COOKIE = 'lc_csrf';
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100_000;

function hex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...view].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(value: string): Uint8Array {
  return new Uint8Array(value.match(/.{2}/g)?.map((byte) => parseInt(byte, 16)) ?? []);
}

export async function hashPassword(password: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))): Promise<{ hash: string; salt: string }> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(salt) as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return { hash: hex(bits), salt };
}

export async function verifyPassword(password: string, expectedHash: string, salt: string): Promise<boolean> {
  const { hash } = await hashPassword(password, salt);
  if (hash.length !== expectedHash.length) return false;
  let difference = 0;
  for (let index = 0; index < hash.length; index += 1) difference |= hash.charCodeAt(index) ^ expectedHash.charCodeAt(index);
  return difference === 0;
}

export async function createSession(env: Env, userId: string): Promise<{ token: string; csrfToken: string; expiresAt: string }> {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, csrfToken, expiresAt).run();
  return { token, csrfToken, expiresAt };
}

export function setSessionCookies(c: Context<AppEnv>, token: string, csrfToken: string): void {
  const { secure, sameSite } = cookiePolicy(c);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  });
  setCookie(c, CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  });
}

function cookiePolicy(c: Context): { secure: boolean; sameSite: 'Strict' | 'None' } {
  const origin = c.req.header('origin');
  let crossOrigin = false;
  if (origin) {
    try { crossOrigin = new URL(origin).host !== new URL(c.req.url).host; } catch { crossOrigin = false; }
  }
  return { secure: c.env.ENVIRONMENT === 'production' || crossOrigin, sameSite: crossOrigin ? 'None' : 'Strict' };
}

export function clearSessionCookies(c: Context<AppEnv>): void {
  const policy = cookiePolicy(c);
  setCookie(c, SESSION_COOKIE, '', { ...policy, httpOnly: true, path: '/', maxAge: 0 });
  setCookie(c, CSRF_COOKIE, '', { ...policy, httpOnly: false, path: '/', maxAge: 0 });
}

export async function getAuthUser(c: Context<AppEnv>): Promise<AuthUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const row = await c.env.DB.prepare(`
    SELECT u.id, u.email, u.display_name_ar AS displayNameAr, u.role, u.status
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).bind(await sha256(token), nowIso()).first<{
    id: string; email: string; displayNameAr: string; role: 'player' | 'admin'; status: 'active' | 'suspended';
  }>();
  if (!row || row.status !== 'active') return null;
  return row;
}

export async function requireUser(c: Context<AppEnv>): Promise<AuthUser> {
  const user = await getAuthUser(c);
  if (!user) throw new AppError(401, 'AUTH_REQUIRED', 'يجب تسجيل الدخول للمتابعة.');
  c.set('user', user);
  return user;
}

export async function requireAdmin(c: Context<AppEnv>): Promise<AuthUser> {
  const user = await requireUser(c);
  if (user.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'هذه العملية متاحة لمسؤولي النظام فقط.');
  return user;
}

export const csrfProtection: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) return next();
  if (c.req.path.endsWith('/auth/login') || c.req.path.endsWith('/auth/register')) return next();
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return next();
  const session = await c.env.DB.prepare('SELECT csrf_token FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(token), nowIso()).first<{ csrf_token: string }>();
  const supplied = c.req.header('x-csrf-token') ?? '';
  if (!session || !supplied || supplied !== session.csrf_token) {
    throw new AppError(403, 'CSRF_INVALID', 'جلسة التحقق غير صالحة. حدّث الصفحة وأعد المحاولة.');
  }
  await next();
};

export async function publicPlayer(env: Env, userId: string): Promise<PlayerPublic> {
  const row = await env.DB.prepare(`
    SELECT id, email, display_name_ar AS displayNameAr, avatar_url AS avatarUrl,
      role, level, xp, coins, gems, pvp_rating AS pvpRating, wins, losses
    FROM users WHERE id = ?
  `).bind(userId).first<PlayerPublic>();
  if (!row) throw new AppError(404, 'USER_NOT_FOUND', 'اللاعب غير موجود.');
  return row;
}
