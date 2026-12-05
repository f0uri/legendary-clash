import type { CardView, PackView, Rarity, ShopOfferView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { all, nowIso, one, randomId, statement } from './db.js';
import { getPublishedCards } from './catalog.js';
import { checkAchievements, updateMissionProgress } from './players.js';

interface PackRow {
  id: string;
  pack_key: string;
  name_ar: string;
  description_ar: string;
  price_coins: number;
  price_gems: number;
  card_count: number;
  rarity_weights_json: string;
  is_active: number;
}

interface OfferRow {
  id: string;
  offer_key: string;
  name_ar: string;
  description_ar: string;
  item_type: ShopOfferView['itemType'];
  item_key: string;
  price_currency: ShopOfferView['priceCurrency'];
  price_amount: number;
  stock: number | null;
  is_active: number;
}

export async function getPacks(env: Env): Promise<PackView[]> {
  const rows = await all<PackRow>(env.DB, 'SELECT * FROM packs WHERE is_active = 1 ORDER BY price_gems, price_coins');
  return rows.map((row) => ({
    id: row.id,
    key: row.pack_key,
    nameAr: row.name_ar,
    descriptionAr: row.description_ar,
    priceCoins: row.price_coins,
    priceGems: row.price_gems,
    cardCount: row.card_count,
    isActive: row.is_active === 1,
  }));
}

export async function getShopOffers(env: Env): Promise<ShopOfferView[]> {
  const rows = await all<OfferRow>(env.DB, 'SELECT * FROM shop_offers WHERE is_active = 1 ORDER BY price_amount');
  return rows.map((row) => ({
    id: row.id,
    key: row.offer_key,
    nameAr: row.name_ar,
    descriptionAr: row.description_ar,
    itemType: row.item_type,
    itemKey: row.item_key,
    priceCurrency: row.price_currency,
    priceAmount: row.price_amount,
    stock: row.stock,
    isActive: row.is_active === 1,
  }));
}

function randomUnit(): number {
  return (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 4_294_967_296;
}

function weightedRarity(weights: Record<Rarity, number>): Rarity {
  const entries = Object.entries(weights) as Array<[Rarity, number]>;
  const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (total <= 0) return 'common';
  let roll = randomUnit() * total;
  for (const [rarity, weight] of entries) {
    roll -= Math.max(0, weight);
    if (roll <= 0) return rarity;
  }
  return entries[entries.length - 1]?.[0] ?? 'common';
}

async function choosePackCards(env: Env, pack: PackRow): Promise<CardView[]> {
  const catalog = await getPublishedCards(env);
  if (catalog.length === 0) throw new AppError(503, 'CATALOG_NOT_READY', 'لا توجد بطاقات منشورة.');
  const weights = JSON.parse(pack.rarity_weights_json) as Record<Rarity, number>;
  const chosen: CardView[] = [];
  for (let index = 0; index < pack.card_count; index += 1) {
    const rarity = weightedRarity(weights);
    const pool = catalog.filter((card) => card.rarity === rarity);
    const fallback = pool.length > 0 ? pool : catalog;
    chosen.push(fallback[Math.floor(randomUnit() * fallback.length)] as CardView);
  }
  return chosen;
}

function cardGrantStatements(env: Env, userId: string, cards: CardView[], affordable: string, affordableArgs: Array<string | number> = []) {
  const unique = [...new Map(cards.map((card) => [card.id, card])).values()];
  return unique.map((card) => statement(env.DB, `
    INSERT INTO user_cards (user_id, card_id, quantity) VALUES (?, ?, ?)
    ON CONFLICT(user_id, card_id) DO UPDATE SET quantity = user_cards.quantity + excluded.quantity, updated_at = ?
    WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND ${affordable})
  `, userId, card.id, cards.filter((entry) => entry.id === card.id).length, nowIso(), userId, ...affordableArgs));
}

export async function openPack(env: Env, userId: string, packId: string): Promise<{ openingId: string; cards: CardView[] }> {
  const pack = await one<PackRow>(env.DB, 'SELECT * FROM packs WHERE id = ? AND is_active = 1', packId);
  if (!pack) throw new AppError(404, 'PACK_NOT_FOUND', 'الحزمة غير متاحة.');
  const currency: 'coins' | 'gems' = pack.price_gems > 0 ? 'gems' : 'coins';
  const price = currency === 'gems' ? pack.price_gems : pack.price_coins;
  const cards = await choosePackCards(env, pack);
  const openingId = randomId('opening-');
  const affordable = currency === 'gems' ? 'gems >= ?' : 'coins >= ?';
  const results = await env.DB.batch([
    statement(env.DB, `
      INSERT INTO pack_openings (id, user_id, pack_id, cost_currency, cost_amount, cards_json)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND ${affordable})
    `, openingId, userId, pack.id, currency, price, JSON.stringify(cards.map((card) => card.id)), userId, price),
    ...cardGrantStatements(env, userId, cards, affordable, [price]),
    statement(env.DB, `UPDATE users SET ${currency} = ${currency} - ?, updated_at = ? WHERE id = ? AND ${currency} >= ?`, price, nowIso(), userId, price),
  ]);
  if (!results[0] || results[0].meta.changes !== 1) throw new AppError(409, 'INSUFFICIENT_FUNDS', 'رصيدك غير كافٍ لفتح هذه الحزمة.');
  await updateMissionProgress(env, userId, 'packs_opened', 1);
  await checkAchievements(env, userId);
  return { openingId, cards };
}

export async function purchaseOffer(env: Env, userId: string, offerId: string): Promise<{ messageAr: string; cards?: CardView[] }> {
  const offer = await one<OfferRow>(env.DB, 'SELECT * FROM shop_offers WHERE id = ? AND is_active = 1', offerId);
  if (!offer) throw new AppError(404, 'OFFER_NOT_FOUND', 'العرض غير متاح.');
  const purchaseId = randomId('purchase-');
  const price = offer.price_amount;
  const currency = offer.price_currency;
  const affordable = `${currency} >= ?`;
  const stockCondition = offer.stock === null ? '1 = 1' : '(SELECT stock FROM shop_offers WHERE id = ?) > 0';
  const stockValues = offer.stock === null ? [] : [offer.id];
  const conditionArgs = [userId, price, ...stockValues];
  const grantCondition = `${affordable} AND ${stockCondition}`;
  const grantArgs = [price, ...stockValues];
  let cards: CardView[] | undefined;
  let pack: PackRow | null = null;
  if (offer.item_type === 'pack') {
    pack = await one<PackRow>(env.DB, 'SELECT * FROM packs WHERE (id = ? OR pack_key = ?) AND is_active = 1', offer.item_key, offer.item_key);
    if (!pack) throw new AppError(409, 'OFFER_UNAVAILABLE', 'الحزمة المرتبطة بالعرض غير متاحة.');
    cards = await choosePackCards(env, pack);
  }
  if (offer.item_type === 'card') {
    const catalog = await getPublishedCards(env);
    const card = catalog.find((entry) => entry.id === offer.item_key);
    if (!card) throw new AppError(409, 'OFFER_UNAVAILABLE', 'البطاقة المرتبطة بالعرض غير متاحة.');
    cards = [card];
  }
  const itemCoins = offer.item_type === 'coins' ? Number(offer.item_key) : 0;
  const itemGems = offer.item_type === 'gems' ? Number(offer.item_key) : 0;
  if (!Number.isSafeInteger(itemCoins) || !Number.isSafeInteger(itemGems) || itemCoins < 0 || itemGems < 0) {
    throw new AppError(503, 'INVALID_OFFER', 'إعداد العرض غير صالح.');
  }
  const statements = [
    statement(env.DB, `
      INSERT INTO purchases (id, user_id, offer_id, quantity, price_currency, price_amount)
      SELECT ?, ?, ?, 1, ?, ? WHERE EXISTS (
        SELECT 1 FROM users WHERE id = ? AND ${affordable}
      ) AND ${stockCondition}
    `, purchaseId, userId, offer.id, currency, price, ...conditionArgs),
  ];
  if (cards && cards.length > 0) {
    statements.push(...cardGrantStatements(env, userId, cards, grantCondition, grantArgs));
    if (pack) {
      statements.push(statement(env.DB, `
        INSERT INTO pack_openings (id, user_id, pack_id, cost_currency, cost_amount, cards_json)
        SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND ${grantCondition})
      `, randomId('opening-'), userId, pack.id, currency, price, JSON.stringify(cards.map((card) => card.id)), userId, ...grantArgs));
    }
  }
  statements.push(statement(env.DB, `
    UPDATE users SET coins = coins - ? + ?, gems = gems - ? + ?, updated_at = ?
    WHERE id = ? AND ${grantCondition}
  `, currency === 'coins' ? price : 0, itemCoins, currency === 'gems' ? price : 0, itemGems, nowIso(), userId, ...grantArgs));
  if (offer.stock !== null) {
    statements.push(statement(env.DB, `
      UPDATE shop_offers SET stock = stock - 1, updated_at = ?
      WHERE id = ? AND stock > 0 AND EXISTS (SELECT 1 FROM users WHERE id = ? AND ${affordable})
    `, nowIso(), offer.id, userId, price));
  }
  const results = await env.DB.batch(statements);
  if (!results[0] || results[0].meta.changes !== 1) throw new AppError(409, 'PURCHASE_UNAVAILABLE', 'تعذر إتمام الشراء. تحقق من الرصيد أو توفر العرض.');
  if (pack) await updateMissionProgress(env, userId, 'packs_opened', 1);
  await checkAchievements(env, userId);
  return { messageAr: 'تم الشراء بنجاح وأضيفت العناصر إلى حسابك.', cards };
}
