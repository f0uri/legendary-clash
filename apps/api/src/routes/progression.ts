import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { claimDaily, claimMission, getProgress } from '../players.js';
import { getPacks, getShopOffers, openPack, purchaseOffer } from '../economy.js';
import { all, randomId } from '../db.js';
import { AppError } from '../errors.js';

export const progressionRoutes = new Hono<AppEnv>();

progressionRoutes.get('/progress', async (c) => {
  const user = await requireUser(c);
  return c.json(await getProgress(c.env, user.id));
});

progressionRoutes.post('/daily/claim', async (c) => {
  const user = await requireUser(c);
  return c.json(await claimDaily(c.env, user.id));
});

progressionRoutes.post('/missions/:id/claim', async (c) => {
  const user = await requireUser(c);
  return c.json({ reward: await claimMission(c.env, user.id, c.req.param('id')) });
});

progressionRoutes.get('/packs', async (c) => c.json({ packs: await getPacks(c.env) }));

progressionRoutes.post('/packs/:id/open', async (c) => {
  const user = await requireUser(c);
  return c.json(await openPack(c.env, user.id, c.req.param('id')));
});

progressionRoutes.get('/shop', async (c) => c.json({ offers: await getShopOffers(c.env) }));

progressionRoutes.post('/shop/:id/purchase', async (c) => {
  const user = await requireUser(c);
  return c.json(await purchaseOffer(c.env, user.id, c.req.param('id')));
});

progressionRoutes.get('/content', async (c) => {
  const [announcements, updates, events] = await Promise.all([
    all(c.env.DB, "SELECT id, title_ar AS titleAr, body_ar AS bodyAr, published_at AS publishedAt FROM announcements WHERE is_published = 1 ORDER BY published_at DESC LIMIT 10"),
    all(c.env.DB, "SELECT id, version, title_ar AS titleAr, notes_ar AS notesAr, published_at AS publishedAt FROM updates ORDER BY published_at DESC LIMIT 10"),
    all(c.env.DB, "SELECT id, name_ar AS nameAr, description_ar AS descriptionAr, starts_at AS startsAt, ends_at AS endsAt FROM events WHERE is_active = 1 AND starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now') AND ends_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now')"),
  ]);
  return c.json({ announcements, updates, events });
});

const friendRequestSchema = z.object({ email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()) });

progressionRoutes.get('/friends', async (c) => {
  const user = await requireUser(c);
  const friends = await all(c.env.DB, `
    SELECT f.id, f.status, u.id AS userId, u.display_name_ar AS displayNameAr, u.level, u.pvp_rating AS pvpRating,
      CASE WHEN f.requester_id = ? THEN 'outgoing' ELSE 'incoming' END AS direction
    FROM friendships f JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status IN ('pending', 'accepted')
    ORDER BY f.created_at DESC
  `, user.id, user.id, user.id, user.id);
  return c.json({ friends });
});

progressionRoutes.post('/friends/requests', async (c) => {
  const user = await requireUser(c);
  const input = friendRequestSchema.parse(await c.req.json());
  const target = await c.env.DB.prepare('SELECT id FROM users WHERE email = ? AND status = ?').bind(input.email, 'active').first<{ id: string }>();
  if (!target) throw new AppError(404, 'PLAYER_NOT_FOUND', 'اللاعب غير موجود.');
  if (target.id === user.id) throw new AppError(400, 'INVALID_FRIEND_REQUEST', 'لا يمكنك إضافة نفسك.');
  const existing = await c.env.DB.prepare(`
    SELECT id, status FROM friendships
    WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
  `).bind(user.id, target.id, target.id, user.id).first<{ id: string; status: string }>();
  if (existing?.status === 'accepted') throw new AppError(409, 'ALREADY_FRIENDS', 'أنتما صديقان بالفعل.');
  if (existing?.status === 'pending') throw new AppError(409, 'REQUEST_EXISTS', 'هناك طلب صداقة قائم بالفعل.');
  await c.env.DB.prepare('INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, ?)')
    .bind(randomId('friend-'), user.id, target.id, 'pending').run();
  return c.json({ ok: true }, 201);
});

progressionRoutes.post('/friends/requests/:id', async (c) => {
  const user = await requireUser(c);
  const id = c.req.param('id');
  const schema = z.object({ action: z.enum(['accept', 'reject']) });
  const { action } = schema.parse(await c.req.json());
  const result = await c.env.DB.prepare(`
    UPDATE friendships SET status = ?, responded_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id = ? AND addressee_id = ? AND status = 'pending'
  `).bind(action === 'accept' ? 'accepted' : 'rejected', id, user.id).run();
  if (result.meta.changes !== 1) throw new AppError(404, 'FRIEND_REQUEST_NOT_FOUND', 'طلب الصداقة غير موجود.');
  return c.json({ ok: true });
});

progressionRoutes.get('/rankings', async (c) => {
  const rows = await all(c.env.DB, `
    SELECT u.id, u.display_name_ar AS displayNameAr, u.level, r.rating, r.wins, r.losses
    FROM rankings r JOIN users u ON u.id = r.user_id WHERE u.status = 'active'
    ORDER BY r.rating DESC, r.wins DESC LIMIT 50
  `);
  return c.json({ rankings: rows });
});
