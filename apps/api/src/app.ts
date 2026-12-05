import { Hono } from 'hono';
import { CARD_TYPES, ELEMENTS, RARITIES, CARD_TYPE_NAMES_AR, ELEMENT_NAMES_AR, RARITY_NAMES_AR } from '@legendary/contracts';
import type { AppEnv, Env } from './types.js';
import { errorResponse } from './errors.js';
import { browserSecurity, requestGuard } from './security.js';
import { csrfProtection } from './auth.js';
import { getGameSettings } from './catalog.js';
import { authRoutes } from './routes/auth.js';
import { cardRoutes } from './routes/cards.js';
import { deckRoutes } from './routes/decks.js';
import { battleRoutes } from './routes/battles.js';
import { pvpRoutes } from './routes/pvp.js';
import { progressionRoutes } from './routes/progression.js';
import { adminRoutes } from './routes/admin.js';
import { imageRoutes } from './routes/images.js';
import { modeRoutes } from './routes/modes.js';

export function createApp(env: Env): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('requestId', crypto.randomUUID());
    await next();
  });
  app.use('*', requestGuard);
  app.use('*', browserSecurity);
  app.use('/api/v1/*', csrfProtection);

  app.get('/health', (c) => c.json({ status: 'ok', service: 'legendary-clash-api', time: new Date().toISOString() }));
  app.get('/api/v1/health', (c) => c.json({ status: 'ok', service: 'legendary-clash-api', time: new Date().toISOString() }));
  app.get('/api/v1/config', async (c) => c.json({
    elements: ELEMENTS.map((id) => ({ id, nameAr: ELEMENT_NAMES_AR[id] })),
    rarities: RARITIES.map((id) => ({ id, nameAr: RARITY_NAMES_AR[id] })),
    cardTypes: CARD_TYPES.map((id) => ({ id, nameAr: CARD_TYPE_NAMES_AR[id] })),
    settings: await getGameSettings(env),
  }));

  app.route('/api/v1', authRoutes);
  app.route('/api/v1', cardRoutes);
  app.route('/api/v1', deckRoutes);
  app.route('/api/v1', battleRoutes);
  app.route('/api/v1', pvpRoutes);
  app.route('/api/v1', progressionRoutes);
  app.route('/api/v1', adminRoutes);
  app.route('/api/v1', imageRoutes);
  app.route('/api/v1', modeRoutes);

  app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', messageAr: 'المسار غير موجود.' } }, 404));
  app.onError((error, c) => errorResponse(error, c.get('requestId') ?? 'unknown'));
  return app;
}
