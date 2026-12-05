import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types.js';
import { hashPassword, verifyPassword, createSession, setSessionCookies, clearSessionCookies, requireUser, publicPlayer, SESSION_COOKIE } from '../auth.js';
import { getCookie } from 'hono/cookie';
import { randomId, sha256 } from '../db.js';
import { consumeRateLimit, requestKey } from '../security.js';
import { createPlayerWithStarter } from '../players.js';
import { getGameSettings } from '../catalog.js';
import { AppError } from '../errors.js';

const credentialsSchema = z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
  password: z.string().min(10, 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.').max(128),
});

const registerSchema = credentialsSchema.extend({
  displayNameAr: z.string().trim().min(2, 'الاسم يجب أن يكون حرفين على الأقل.').max(30),
});

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/auth/register', async (c) => {
  await consumeRateLimit(c.env, requestKey(c, 'register'), 10, 3600);
  const input = registerSchema.parse(await c.req.json());
  const { hash, salt } = await hashPassword(input.password);
  const settings = await getGameSettings(c.env);
  await createPlayerWithStarter(c.env, {
    id: randomId('user-'), email: input.email, passwordHash: hash, passwordSalt: salt, displayNameAr: input.displayNameAr,
    starterCoins: settings.starterCoins, starterGems: settings.starterGems,
  });
  const user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(input.email).first<{ id: string }>();
  if (!user) throw new AppError(500, 'REGISTRATION_FAILED', 'تعذر إكمال التسجيل.');
  const session = await createSession(c.env, user.id);
  setSessionCookies(c, session.token, session.csrfToken);
  return c.json({ user: await publicPlayer(c.env, user.id), csrfToken: session.csrfToken }, 201);
});

authRoutes.post('/auth/login', async (c) => {
  await consumeRateLimit(c.env, requestKey(c, 'login'), 10, 900);
  const input = credentialsSchema.parse(await c.req.json());
  const user = await c.env.DB.prepare('SELECT id, password_hash, password_salt, status FROM users WHERE email = ?')
    .bind(input.email).first<{ id: string; password_hash: string; password_salt: string; status: string }>();
  if (!user || !(await verifyPassword(input.password, user.password_hash, user.password_salt)) || user.status !== 'active') {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }
  await c.env.DB.prepare("UPDATE users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(user.id).run();
  const session = await createSession(c.env, user.id);
  setSessionCookies(c, session.token, session.csrfToken);
  return c.json({ user: await publicPlayer(c.env, user.id), csrfToken: session.csrfToken });
});

authRoutes.post('/auth/logout', async (c) => {
  await requireUser(c);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  clearSessionCookies(c);
  return c.json({ ok: true });
});

authRoutes.get('/auth/me', async (c) => {
  const user = await requireUser(c);
  return c.json({ user: await publicPlayer(c.env, user.id) });
});
