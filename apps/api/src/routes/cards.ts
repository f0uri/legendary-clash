import { Hono } from 'hono';
import type { CardType, CardView, CollectionCard, Element, Rarity } from '@legendary/contracts';
import { CARD_TYPES, ELEMENTS, RARITIES } from '@legendary/contracts';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { cardImageUrl, getCardById, getCardBySlug, getPublishedCards } from '../catalog.js';
import { all } from '../db.js';
import { AppError } from '../errors.js';

function present(card: CardView) {
  return { ...card, imageUrl: cardImageUrl(card) };
}

export const cardRoutes = new Hono<AppEnv>();

cardRoutes.get('/cards', async (c) => {
  const type = c.req.query('type');
  const element = c.req.query('element');
  const rarity = c.req.query('rarity');
  const query = c.req.query('q')?.trim().toLowerCase() ?? '';
  if (type && !CARD_TYPES.includes(type as CardType)) throw new AppError(400, 'INVALID_FILTER', 'نوع البطاقة غير صالح.');
  if (element && !ELEMENTS.includes(element as Element)) throw new AppError(400, 'INVALID_FILTER', 'العنصر غير صالح.');
  if (rarity && !RARITIES.includes(rarity as Rarity)) throw new AppError(400, 'INVALID_FILTER', 'الندرة غير صالحة.');
  let cards = await getPublishedCards(c.env);
  if (type) cards = cards.filter((card) => card.cardType === type);
  if (element) cards = cards.filter((card) => card.element === element);
  if (rarity) cards = cards.filter((card) => card.rarity === rarity);
  if (query) cards = cards.filter((card) => `${card.nameAr} ${card.nameEn} ${card.descriptionAr}`.toLowerCase().includes(query));
  return c.json({ cards: cards.map(present) });
});

cardRoutes.get('/cards/:slug', async (c) => {
  const card = await getCardBySlug(c.env, c.req.param('slug'));
  if (!card) throw new AppError(404, 'CARD_NOT_FOUND', 'البطاقة غير موجودة.');
  return c.json({ card: present(card) });
});

cardRoutes.get('/collection', async (c) => {
  const user = await requireUser(c);
  const rows = await all<{ card_id: string; quantity: number; level: number; xp: number }>(c.env.DB, `
    SELECT card_id, quantity, level, xp FROM user_cards WHERE user_id = ? ORDER BY created_at
  `, user.id);
  const collection: CollectionCard[] = [];
  for (const row of rows) {
    const card = await getCardById(c.env, row.card_id);
    if (card) collection.push({ card: present(card) as CardView, quantity: row.quantity, level: row.level, xp: row.xp });
  }
  return c.json({ cards: collection.map((entry) => ({ ...entry, card: present(entry.card) })) });
});
