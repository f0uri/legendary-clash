import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { requireAdmin } from '../auth.js';
import { AppError } from '../errors.js';
import { invalidateCatalog } from '../catalog.js';
import { nowIso, randomId } from '../db.js';
import { audit, ipHash } from '../security.js';

export const imageRoutes = new Hono<AppEnv>();
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function detectImage(bytes: Uint8Array, contentType: string): 'png' | 'jpeg' | 'webp' {
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (png && contentType === 'image/png') return 'png';
  if (jpeg && contentType === 'image/jpeg') return 'jpeg';
  if (webp && contentType === 'image/webp') return 'webp';
  throw new AppError(400, 'INVALID_IMAGE', 'صيغة الصورة غير صالحة. استخدم PNG أو JPEG أو WebP.');
}

imageRoutes.post('/admin/cards/:id/image', async (c) => {
  await requireAdmin(c);
  const cardId = c.req.param('id');
  const card = await c.env.DB.prepare('SELECT id, version FROM cards WHERE id = ? AND archived_at IS NULL').bind(cardId).first<{ id: string; version: number }>();
  if (!card) throw new AppError(404, 'CARD_NOT_FOUND', 'البطاقة غير موجودة.');
  const body = await c.req.parseBody();
  const file = body.image;
  if (!file || typeof file === 'string') throw new AppError(400, 'IMAGE_REQUIRED', 'اختر ملف صورة.');
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) throw new AppError(400, 'IMAGE_TOO_LARGE', 'حجم الصورة يجب أن يكون بين 1 بايت و3 ميجابايت.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = detectImage(bytes, file.type);
  const key = `cards/${cardId}/${card.version}/${randomId('img-')}.${extension}`;
  await c.env.CARD_IMAGES.put(key, bytes, { httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' } });
  await c.env.DB.prepare('UPDATE cards SET image_key = ?, version = version + 1, updated_at = ? WHERE id = ?').bind(key, nowIso(), cardId).run();
  await invalidateCatalog(c.env);
  await audit(c.env, c.get('user').id, 'card.image', 'card', cardId, { key, size: file.size }, await ipHash(c));
  return c.json({ imageKey: key, imageUrl: `/api/v1/images/${key}` }, 201);
});

imageRoutes.get('/images/*', async (c) => {
  const key = c.req.path.slice('/api/v1/images/'.length);
  if (!key || key.length > 300 || !/^cards\/[a-zA-Z0-9-]+\/\d+\/[a-zA-Z0-9-]+\.(png|jpeg|webp)$/.test(key)) {
    throw new AppError(404, 'IMAGE_NOT_FOUND', 'الصورة غير موجودة.');
  }
  const object = await c.env.CARD_IMAGES.get(key);
  if (!object) throw new AppError(404, 'IMAGE_NOT_FOUND', 'الصورة غير موجودة.');
  c.header('Content-Type', object.httpMetadata?.contentType ?? 'application/octet-stream');
  c.header('Cache-Control', 'public, max-age=31536000, immutable');
  c.header('X-Content-Type-Options', 'nosniff');
  if (object.httpMetadata?.contentType) c.header('Content-Type', object.httpMetadata.contentType);
  return c.body(object.body);
});
