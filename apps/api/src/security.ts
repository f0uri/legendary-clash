import type { MiddlewareHandler } from 'hono';
import type { Context } from 'hono';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { nowIso, sha256 } from './db.js';

export function allowedOrigin(origin: string, requestUrl: string, configured: string): boolean {
  const entries = configured.split(',').map((entry) => entry.trim()).filter(Boolean);
  if (entries.includes(origin)) return true;
  try {
    return new URL(origin).host === new URL(requestUrl).host;
  } catch {
    return false;
  }
}

export const browserSecurity: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const origin = c.req.header('origin');
  const fetchSite = c.req.header('sec-fetch-site');
  if (fetchSite === 'cross-site' && (!origin || !allowedOrigin(origin, c.req.url, c.env.ALLOWED_ORIGINS))) {
    throw new AppError(403, 'CROSS_SITE_REQUEST', 'الطلبات عبر المواقع غير مسموحة.');
  }
  if (origin && !allowedOrigin(origin, c.req.url, c.env.ALLOWED_ORIGINS)) {
    throw new AppError(403, 'ORIGIN_NOT_ALLOWED', 'مصدر الطلب غير مسموح.');
  }
  if (origin) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Access-Control-Allow-Credentials', 'true');
    c.header('Vary', 'Origin');
  }
  c.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  c.header('Access-Control-Allow-Headers', 'Content-Type,X-CSRF-Token,X-Request-Id');
  c.header('Access-Control-Max-Age', '600');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (c.req.method === 'OPTIONS') return c.body(null, 204);
  await next();
};

export const requestGuard: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const declaredLength = Number(c.req.header('content-length') ?? 0);
  const multipart = c.req.header('content-type')?.startsWith('multipart/form-data') ?? false;
  const maxBytes = multipart ? 4 * 1024 * 1024 : 1024 * 1024;
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'حجم الطلب أكبر من الحد المسموح.');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    await consumeRateLimit(c.env, requestKey(c, 'mutation'), 240, 60);
  }
  await next();
};

export async function consumeRateLimit(env: Env, key: string, limit: number, windowSeconds: number): Promise<void> {
  const now = Date.now();
  const nowText = nowIso();
  const expiry = new Date(now + windowSeconds * 1000).toISOString();
  await env.DB.prepare(`
    INSERT INTO rate_limits (key, count, window_started_at, expires_at)
    VALUES (?, 1, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
      window_started_at = CASE WHEN expires_at <= ? THEN excluded.window_started_at ELSE window_started_at END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
  `).bind(key, nowText, expiry, nowText, nowText, nowText).run();
  const row = await env.DB.prepare('SELECT count FROM rate_limits WHERE key = ?').bind(key).first<{ count: number }>();
  if (!row || row.count > limit) {
    throw new AppError(429, 'RATE_LIMITED', 'طلبات كثيرة. انتظر قليلًا ثم أعد المحاولة.');
  }
}

export function requestKey(c: Context, scope: string): string {
  const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  return `${scope}:${ip}`;
}

export async function ipHash(c: Context): Promise<string> {
  const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
  return sha256(ip);
}

export async function audit(
  env: Env,
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
  hashedIp: string | null = null,
): Promise<void> {
  await env.DB.prepare(`
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, ip_hash, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(actorUserId, action, entityType, entityId, hashedIp, JSON.stringify(metadata)).run();
}
