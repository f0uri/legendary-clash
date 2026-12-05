import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { CardView, DeckView } from '@legendary/contracts';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { getCardById, getPublishedCards } from '../catalog.js';
import { all, nowIso, one, randomId, run, statement } from '../db.js';
import { AppError } from '../errors.js';

const deckSchema = z.object({
  nameAr: z.string().trim().min(2).max(40),
  cards: z.array(z.object({ cardId: z.string().min(1), isMonster: z.boolean() })).min(3).max(7),
});

interface DeckRow { id: string; name_ar: string; is_active: number }
interface DeckCardRow { card_id: string; is_monster: number; slot: number }

async function validateDeck(c: Context<AppEnv>, userId: string, input: z.infer<typeof deckSchema>): Promise<CardView[]> {
  const ids = input.cards.map((card) => card.cardId);
  if (new Set(ids).size !== ids.length) throw new AppError(400, 'DUPLICATE_CARD', 'لا يمكن تكرار البطاقة نفسها في الفريق.');
  if (input.cards.filter((card) => card.isMonster).length !== 3) throw new AppError(400, 'INVALID_TEAM', 'اختر ثلاثة وحوش بالضبط.');
  const catalog = await getPublishedCards(c.env);
  const byId = new Map(catalog.map((card) => [card.id, card]));
  const owned = await all<{ card_id: string }>(c.env.DB, 'SELECT card_id FROM user_cards WHERE user_id = ?', userId);
  const ownedIds = new Set(owned.map((row) => row.card_id));
  return input.cards.map((entry) => {
    const card = byId.get(entry.cardId);
    if (!card) throw new AppError(400, 'CARD_UNAVAILABLE', 'إحدى البطاقات غير متاحة.');
    if (!ownedIds.has(card.id)) throw new AppError(403, 'CARD_NOT_OWNED', 'لا تملك إحدى البطاقات المختارة.');
    if (entry.isMonster !== (card.cardType === 'monster')) throw new AppError(400, 'WRONG_CARD_SLOT', 'موضع البطاقة لا يطابق نوعها.');
    return card;
  });
}

async function getDeckView(c: Context<AppEnv>, userId: string, deckId: string): Promise<DeckView> {
  const deck = await one<DeckRow>(c.env.DB, 'SELECT id, name_ar, is_active FROM decks WHERE id = ? AND user_id = ?', deckId, userId);
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'الفريق غير موجود.');
  const rows = await all<DeckCardRow>(c.env.DB, 'SELECT card_id, is_monster, slot FROM deck_cards WHERE deck_id = ? ORDER BY slot', deckId);
  const cards: DeckView['cards'] = [];
  for (const row of rows) {
    const card = await getCardById(c.env, row.card_id);
    if (!card) throw new AppError(409, 'CARD_UNAVAILABLE', 'تحتوي المجموعة على بطاقة لم تعد متاحة.');
    cards.push({ cardId: row.card_id, isMonster: row.is_monster === 1, card });
  }
  return { id: deck.id, nameAr: deck.name_ar, isActive: deck.is_active === 1, cards };
}

export const deckRoutes = new Hono<AppEnv>();

deckRoutes.get('/decks', async (c) => {
  const user = await requireUser(c);
  const rows = await all<DeckRow>(c.env.DB, 'SELECT id, name_ar, is_active FROM decks WHERE user_id = ? ORDER BY created_at', user.id);
  const decks = await Promise.all(rows.map((row) => getDeckView(c, user.id, row.id)));
  return c.json({ decks });
});

deckRoutes.get('/decks/:id', async (c) => {
  const user = await requireUser(c);
  return c.json({ deck: await getDeckView(c, user.id, c.req.param('id')) });
});

deckRoutes.post('/decks', async (c) => {
  const user = await requireUser(c);
  const input = deckSchema.parse(await c.req.json());
  await validateDeck(c, user.id, input);
  const existing = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM decks WHERE user_id = ?', user.id);
  const id = randomId('deck-');
  await c.env.DB.batch([
    statement(c.env.DB, 'INSERT INTO decks (id, user_id, name_ar, is_active) VALUES (?, ?, ?, ?)', id, user.id, input.nameAr, existing?.count === 0 ? 1 : 0),
    ...input.cards.map((card, slot) => statement(c.env.DB, 'INSERT INTO deck_cards (deck_id, card_id, slot, is_monster) VALUES (?, ?, ?, ?)', id, card.cardId, slot, card.isMonster ? 1 : 0)),
  ]);
  return c.json({ deck: await getDeckView(c, user.id, id) }, 201);
});

deckRoutes.put('/decks/:id', async (c) => {
  const user = await requireUser(c);
  const id = c.req.param('id');
  const input = deckSchema.parse(await c.req.json());
  await getDeckView(c, user.id, id);
  await validateDeck(c, user.id, input);
  await c.env.DB.batch([
    statement(c.env.DB, 'UPDATE decks SET name_ar = ?, updated_at = ? WHERE id = ? AND user_id = ?', input.nameAr, nowIso(), id, user.id),
    statement(c.env.DB, 'DELETE FROM deck_cards WHERE deck_id = ?', id),
    ...input.cards.map((card, slot) => statement(c.env.DB, 'INSERT INTO deck_cards (deck_id, card_id, slot, is_monster) VALUES (?, ?, ?, ?)', id, card.cardId, slot, card.isMonster ? 1 : 0)),
  ]);
  return c.json({ deck: await getDeckView(c, user.id, id) });
});

deckRoutes.post('/decks/:id/activate', async (c) => {
  const user = await requireUser(c);
  const id = c.req.param('id');
  await getDeckView(c, user.id, id);
  await c.env.DB.batch([
    statement(c.env.DB, 'UPDATE decks SET is_active = 0, updated_at = ? WHERE user_id = ?', nowIso(), user.id),
    statement(c.env.DB, 'UPDATE decks SET is_active = 1, updated_at = ? WHERE id = ? AND user_id = ?', nowIso(), id, user.id),
  ]);
  return c.json({ deck: await getDeckView(c, user.id, id) });
});

deckRoutes.delete('/decks/:id', async (c) => {
  const user = await requireUser(c);
  const id = c.req.param('id');
  const result = await run(c.env.DB, 'DELETE FROM decks WHERE id = ? AND user_id = ?', id, user.id);
  if (result.meta.changes !== 1) throw new AppError(404, 'DECK_NOT_FOUND', 'الفريق غير موجود.');
  return c.json({ ok: true });
});
