import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { CardType, CardView, Element, Rarity, SkillView } from '@legendary/contracts';
import { CARD_TYPES, ELEMENTS, RARITIES, STATUS_EFFECTS } from '@legendary/contracts';
import type { AppEnv, Env } from '../types.js';
import { requireAdmin } from '../auth.js';
import { AppError } from '../errors.js';
import { all, nowIso, one, randomId, run, statement } from '../db.js';
import { audit, ipHash } from '../security.js';
import { getCardById, invalidateCatalog } from '../catalog.js';
import { grantReward } from '../players.js';
import { createTournament, listTournaments } from '../tournament-service.js';

const adminRoutes = new Hono<AppEnv>();
adminRoutes.use('/admin/*', async (c, next) => {
  await requireAdmin(c);
  await next();
});

const cardSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,80}$/).optional(),
  nameAr: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().max(80).default(''),
  descriptionAr: z.string().trim().min(2).max(500),
  cardType: z.enum(CARD_TYPES),
  rarity: z.enum(RARITIES),
  element: z.enum(ELEMENTS),
  hp: z.number().int().min(0).max(100000),
  atk: z.number().int().min(0).max(100000),
  def: z.number().int().min(0).max(100000),
  energyCost: z.number().int().min(0).max(20),
  imageAltAr: z.string().trim().max(200).default(''),
  isPublished: z.boolean().default(false),
  skillIds: z.array(z.string()).max(5).default([]),
});

const skillSchema = z.object({
  skillKey: z.string().regex(/^[a-z0-9-]{3,80}$/),
  nameAr: z.string().trim().min(2).max(80),
  descriptionAr: z.string().trim().min(2).max(300),
  effectType: z.enum(['damage', 'heal', 'shield', 'energy', 'status', 'buff']),
  power: z.number().min(0).max(100),
  energyCost: z.number().int().min(0).max(20),
  cooldown: z.number().int().min(0).max(10),
  target: z.enum(['enemy', 'self', 'ally_all', 'enemy_all']),
  element: z.enum(ELEMENTS).nullable().default(null),
  statusEffect: z.enum(STATUS_EFFECTS).nullable().default(null),
  statusDuration: z.number().int().min(0).max(20).default(0),
  statusPower: z.number().min(0).max(10000).default(0),
  buffStat: z.enum(['atk', 'def']).nullable().default(null),
  isPublished: z.boolean().default(true),
});

async function adminCard(cardId: string, c: Context<AppEnv>): Promise<CardView> {
  const card = await getCardById(c.env, cardId);
  if (!card) throw new AppError(404, 'CARD_NOT_FOUND', 'البطاقة غير موجودة.');
  return card;
}

async function logAdmin(c: Context<AppEnv>, action: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}): Promise<void> {
  await audit(c.env, c.get('user').id, action, entityType, entityId, metadata, await ipHash(c));
}

async function validateSkillIds(env: Env, skillIds: string[]): Promise<void> {
  if (new Set(skillIds).size !== skillIds.length) throw new AppError(400, 'DUPLICATE_SKILL', 'لا يمكن تكرار المهارة نفسها على البطاقة.');
  for (const skillId of skillIds) {
    const skill = await one<{ id: string }>(env.DB, 'SELECT id FROM skills WHERE id = ?', skillId);
    if (!skill) throw new AppError(400, 'SKILL_NOT_FOUND', 'إحدى المهارات المختارة غير موجودة.');
  }
}

adminRoutes.get('/admin/overview', async (c) => {
  const [players, cards, battles, revenue, recent] = await Promise.all([
    one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM users'),
    one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM cards WHERE archived_at IS NULL'),
    one<{ count: number }>(c.env.DB, "SELECT COUNT(*) AS count FROM battles WHERE status = 'finished'"),
    one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM pack_openings'),
    all(c.env.DB, 'SELECT id, action, entity_type AS entityType, created_at AS createdAt FROM audit_logs ORDER BY id DESC LIMIT 8'),
  ]);
  return c.json({ stats: { players: players?.count ?? 0, cards: cards?.count ?? 0, battles: battles?.count ?? 0, packOpenings: revenue?.count ?? 0 }, recent });
});

adminRoutes.get('/admin/cards', async (c) => {
  const rows = await all<{ id: string }>(c.env.DB, 'SELECT id FROM cards WHERE archived_at IS NULL ORDER BY updated_at DESC');
  const cards = await Promise.all(rows.map((row) => adminCard(row.id, c)));
  return c.json({ cards });
});

adminRoutes.post('/admin/cards', async (c) => {
  const input = cardSchema.parse(await c.req.json());
  if (input.cardType === 'monster' && input.hp <= 0) throw new AppError(400, 'INVALID_CARD', 'الوحش يجب أن يملك صحة أكبر من صفر.');
  await validateSkillIds(c.env, input.skillIds);
  const id = randomId('card-');
  const slug = input.slug ?? `card-${id.slice(-12)}`;
  const results = await c.env.DB.batch([
    statement(c.env.DB, `
      INSERT INTO cards (id, slug, name_ar, name_en, description_ar, card_type, rarity, element, hp, atk, def, energy_cost, image_alt_ar, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, id, slug, input.nameAr, input.nameEn, input.descriptionAr, input.cardType, input.rarity, input.element, input.hp, input.atk, input.def, input.energyCost, input.imageAltAr, input.isPublished ? 1 : 0),
    ...input.skillIds.map((skillId, slot) => statement(c.env.DB, 'INSERT INTO card_skills (card_id, skill_id, slot) VALUES (?, ?, ?)', id, skillId, slot)),
  ]);
  if (!results[0] || results[0].meta.changes !== 1) throw new AppError(409, 'CARD_EXISTS', 'تعذر إنشاء البطاقة. قد يكون المعرّف أو الرابط مستخدمًا.');
  await invalidateCatalog(c.env);
  await logAdmin(c, 'card.create', 'card', id, { slug });
  return c.json({ card: await adminCard(id, c) }, 201);
});

adminRoutes.patch('/admin/cards/:id', async (c) => {
  const id = c.req.param('id');
  const input = cardSchema.partial().parse(await c.req.json());
  const existing = await adminCard(id, c);
  if ((input.cardType ?? existing.cardType) === 'monster' && (input.hp ?? existing.hp) <= 0) {
    throw new AppError(400, 'INVALID_CARD', 'الوحش يجب أن يملك صحة أكبر من صفر.');
  }
  if (input.skillIds !== undefined) await validateSkillIds(c.env, input.skillIds);
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const mapping: Record<string, string> = {
    slug: 'slug', nameAr: 'name_ar', nameEn: 'name_en', descriptionAr: 'description_ar', cardType: 'card_type',
    rarity: 'rarity', element: 'element', hp: 'hp', atk: 'atk', def: 'def', energyCost: 'energy_cost',
    imageAltAr: 'image_alt_ar', isPublished: 'is_published',
  };
  for (const [key, column] of Object.entries(mapping)) {
    const value = input[key as keyof typeof input];
    if (value === undefined) continue;
    fields.push(`${column} = ?`);
    values.push(typeof value === 'boolean' ? (value ? 1 : 0) : value as string | number);
  }
  if (fields.length === 0 && input.skillIds === undefined) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  const statements = [];
  if (fields.length > 0) {
    statements.push(statement(c.env.DB, `UPDATE cards SET ${fields.join(', ')}, version = version + 1, updated_at = ? WHERE id = ?`, ...values, nowIso(), id));
  }
  if (input.skillIds !== undefined) {
    statements.push(statement(c.env.DB, 'DELETE FROM card_skills WHERE card_id = ?', id));
    statements.push(...input.skillIds.map((skillId, slot) => statement(c.env.DB, 'INSERT INTO card_skills (card_id, skill_id, slot) VALUES (?, ?, ?)', id, skillId, slot)));
  }
  await c.env.DB.batch(statements);
  await invalidateCatalog(c.env);
  await logAdmin(c, 'card.update', 'card', id, { fields: Object.keys(input) });
  return c.json({ card: await adminCard(id, c) });
});

adminRoutes.post('/admin/cards/:id/publish', async (c) => {
  const id = c.req.param('id');
  await adminCard(id, c);
  await run(c.env.DB, 'UPDATE cards SET is_published = 1, version = version + 1, updated_at = ? WHERE id = ?', nowIso(), id);
  await invalidateCatalog(c.env);
  await logAdmin(c, 'card.publish', 'card', id);
  return c.json({ card: await adminCard(id, c) });
});

adminRoutes.delete('/admin/cards/:id', async (c) => {
  const id = c.req.param('id');
  await adminCard(id, c);
  const owned = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM user_cards WHERE card_id = ?', id);
  if ((owned?.count ?? 0) > 0) {
    await run(c.env.DB, 'UPDATE cards SET is_published = 0, archived_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), id);
  } else {
    await run(c.env.DB, 'DELETE FROM cards WHERE id = ?', id);
  }
  await invalidateCatalog(c.env);
  await logAdmin(c, 'card.delete', 'card', id, { archived: (owned?.count ?? 0) > 0 });
  return c.json({ ok: true });
});

adminRoutes.get('/admin/skills', async (c) => {
  const rows = await all<SkillView & { skillKey: string; isPublished: boolean }>(c.env.DB, `
    SELECT id, skill_key AS skillKey, name_ar AS nameAr, description_ar AS descriptionAr, effect_type AS effectType,
      power, energy_cost AS energyCost, cooldown, target, element, status_effect AS statusEffect,
      status_duration AS statusDuration, status_power AS statusPower, buff_stat AS buffStat, is_published AS isPublished
    FROM skills ORDER BY created_at DESC
  `);
  return c.json({ skills: rows.map((row) => ({ ...row, isPublished: Boolean(row.isPublished) })) });
});

adminRoutes.post('/admin/skills', async (c) => {
  const input = skillSchema.parse(await c.req.json());
  const id = randomId('skill-');
  await run(c.env.DB, `
    INSERT INTO skills (id, skill_key, name_ar, description_ar, effect_type, power, energy_cost, cooldown, target, element, status_effect, status_duration, status_power, buff_stat, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, id, input.skillKey, input.nameAr, input.descriptionAr, input.effectType, input.power, input.energyCost, input.cooldown, input.target, input.element, input.statusEffect, input.statusDuration, input.statusPower, input.buffStat, input.isPublished ? 1 : 0);
  await invalidateCatalog(c.env);
  await logAdmin(c, 'skill.create', 'skill', id);
  return c.json({ id }, 201);
});

adminRoutes.patch('/admin/skills/:id', async (c) => {
  const id = c.req.param('id');
  const input = skillSchema.partial().parse(await c.req.json());
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const mapping: Record<string, string> = {
    skillKey: 'skill_key', nameAr: 'name_ar', descriptionAr: 'description_ar', effectType: 'effect_type', power: 'power',
    energyCost: 'energy_cost', cooldown: 'cooldown', target: 'target', element: 'element', statusEffect: 'status_effect',
    statusDuration: 'status_duration', statusPower: 'status_power', buffStat: 'buff_stat', isPublished: 'is_published',
  };
  for (const [key, column] of Object.entries(mapping)) {
    const value = input[key as keyof typeof input];
    if (value === undefined) continue;
    fields.push(`${column} = ?`);
    values.push(typeof value === 'boolean' ? (value ? 1 : 0) : value as string | number | null);
  }
  if (fields.length === 0) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  const result = await run(c.env.DB, `UPDATE skills SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...values, nowIso(), id);
  if (result.meta.changes !== 1) throw new AppError(404, 'SKILL_NOT_FOUND', 'المهارة غير موجودة.');
  await invalidateCatalog(c.env);
  await logAdmin(c, 'skill.update', 'skill', id);
  return c.json({ ok: true });
});

adminRoutes.get('/admin/players', async (c) => {
  const rows = await all(c.env.DB, `
    SELECT id, email, display_name_ar AS displayNameAr, role, status, level, xp, coins, gems, pvp_rating AS pvpRating,
      wins, losses, created_at AS createdAt, last_login_at AS lastLoginAt
    FROM users ORDER BY created_at DESC LIMIT 200
  `);
  return c.json({ players: rows });
});

adminRoutes.patch('/admin/players/:id', async (c) => {
  const id = c.req.param('id');
  const schema = z.object({
    role: z.enum(['player', 'admin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    coins: z.number().int().min(0).max(1_000_000_000).optional(),
    gems: z.number().int().min(0).max(1_000_000_000).optional(),
    level: z.number().int().min(1).max(1000).optional(),
    xp: z.number().int().min(0).max(1_000_000_000).optional(),
  });
  const input = schema.parse(await c.req.json());
  const actor = c.get('user');
  if (id === actor.id && (input.status === 'suspended' || (input.role && input.role !== 'admin'))) {
    throw new AppError(400, 'SELF_LOCKOUT', 'لا يمكنك تعليق حسابك أو إزالة دورك الإداري.');
  }
  const fields: string[] = [];
  const values: Array<string | number> = [];
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    fields.push(`${key} = ?`);
    values.push(value);
  }
  if (fields.length === 0) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  const result = await run(c.env.DB, `UPDATE users SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...values, nowIso(), id);
  if (result.meta.changes !== 1) throw new AppError(404, 'PLAYER_NOT_FOUND', 'اللاعب غير موجود.');
  await logAdmin(c, 'player.update', 'user', id, input);
  return c.json({ ok: true });
});

adminRoutes.post('/admin/rewards/grant', async (c) => {
  const schema = z.object({
    userId: z.string().min(1), coins: z.number().int().min(0).max(1_000_000).default(0),
    gems: z.number().int().min(0).max(1_000_000).default(0), xp: z.number().int().min(0).max(1_000_000).default(0),
    reasonAr: z.string().trim().min(2).max(300),
  });
  const input = schema.parse(await c.req.json());
  if (input.coins + input.gems + input.xp === 0) throw new AppError(400, 'EMPTY_REWARD', 'اختر مكافأة واحدة على الأقل.');
  const sourceId = randomId('admin-');
  await grantReward(c.env, input.userId, 'admin', sourceId, { coins: input.coins, gems: input.gems, xp: input.xp }, { reasonAr: input.reasonAr });
  await logAdmin(c, 'reward.grant', 'user', input.userId, input);
  return c.json({ ok: true }, 201);
});

adminRoutes.get('/admin/rewards/grants', async (c) => {
  const rows = await all(c.env.DB, `
    SELECT rg.id, rg.user_id AS userId, u.display_name_ar AS displayNameAr, rg.source_type AS sourceType,
      rg.coins, rg.gems, rg.xp, rg.created_at AS createdAt
    FROM reward_grants rg JOIN users u ON u.id = rg.user_id ORDER BY rg.created_at DESC LIMIT 100
  `);
  return c.json({ grants: rows });
});

const packSchema = z.object({
  packKey: z.string().regex(/^[a-z0-9-]{3,80}$/), nameAr: z.string().trim().min(2).max(80),
  descriptionAr: z.string().trim().min(2).max(300), priceCoins: z.number().int().min(0).max(1_000_000),
  priceGems: z.number().int().min(0).max(1_000_000), cardCount: z.number().int().min(1).max(20),
  rarityWeights: z.record(z.enum(RARITIES), z.number().min(0).max(100)), isActive: z.boolean().default(true),
});

adminRoutes.get('/admin/packs', async (c) => {
  const rows = await all<{ rarity_weights_json: string } & Record<string, unknown>>(c.env.DB, 'SELECT * FROM packs ORDER BY created_at DESC');
  return c.json({ packs: rows.map((row) => ({ ...row, rarityWeights: JSON.parse(row.rarity_weights_json) })) });
});

adminRoutes.post('/admin/packs', async (c) => {
  const input = packSchema.parse(await c.req.json());
  if (Object.values(input.rarityWeights).reduce((sum, value) => sum + value, 0) <= 0) {
    throw new AppError(400, 'INVALID_PACK_WEIGHTS', 'يجب أن يكون مجموع أوزان الندرة أكبر من صفر.');
  }
  const id = randomId('pack-');
  await run(c.env.DB, `
    INSERT INTO packs (id, pack_key, name_ar, description_ar, price_coins, price_gems, card_count, rarity_weights_json, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, id, input.packKey, input.nameAr, input.descriptionAr, input.priceCoins, input.priceGems, input.cardCount, JSON.stringify(input.rarityWeights), input.isActive ? 1 : 0);
  await logAdmin(c, 'pack.create', 'pack', id);
  return c.json({ id }, 201);
});

adminRoutes.patch('/admin/packs/:id', async (c) => {
  const id = c.req.param('id');
  const input = packSchema.partial().parse(await c.req.json());
  if (input.rarityWeights && Object.values(input.rarityWeights).reduce((sum, value) => sum + value, 0) <= 0) {
    throw new AppError(400, 'INVALID_PACK_WEIGHTS', 'يجب أن يكون مجموع أوزان الندرة أكبر من صفر.');
  }
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const mapping: Record<string, string> = { packKey: 'pack_key', nameAr: 'name_ar', descriptionAr: 'description_ar', priceCoins: 'price_coins', priceGems: 'price_gems', cardCount: 'card_count', isActive: 'is_active' };
  for (const [key, column] of Object.entries(mapping)) {
    const value = input[key as keyof typeof input];
    if (value === undefined) continue;
    fields.push(`${column} = ?`);
    values.push(typeof value === 'boolean' ? (value ? 1 : 0) : value as string | number);
  }
  if (input.rarityWeights) { fields.push('rarity_weights_json = ?'); values.push(JSON.stringify(input.rarityWeights)); }
  if (fields.length === 0) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  const result = await run(c.env.DB, `UPDATE packs SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...values, nowIso(), id);
  if (result.meta.changes !== 1) throw new AppError(404, 'PACK_NOT_FOUND', 'الحزمة غير موجودة.');
  await logAdmin(c, 'pack.update', 'pack', id);
  return c.json({ ok: true });
});

const tournamentSchema = z.object({
  nameAr: z.string().trim().min(2).max(80),
  descriptionAr: z.string().trim().min(2).max(300),
  size: z.union([z.literal(4), z.literal(8)]),
  rewardCoins: z.number().int().min(0).max(1_000_000).default(0),
  rewardGems: z.number().int().min(0).max(1_000_000).default(0),
  rewardXp: z.number().int().min(0).max(1_000_000).default(0),
});

adminRoutes.get('/admin/tournaments', async (c) => c.json({ tournaments: await listTournaments(c.env) }));
adminRoutes.post('/admin/tournaments', async (c) => {
  const input = tournamentSchema.parse(await c.req.json());
  const id = await createTournament(c.env, input);
  await logAdmin(c, 'tournament.create', 'tournament', id, input);
  return c.json({ id }, 201);
});

const eventRewardSchema = z.object({
  nameAr: z.string().trim().min(2).max(120),
  metric: z.enum(['ranked_wins', 'ranked_battles', 'tournament_wins', 'tournament_battles']),
  goal: z.number().int().min(1).max(1000),
  rewardCoins: z.number().int().min(0).max(1_000_000).default(0),
  rewardGems: z.number().int().min(0).max(1_000_000).default(0),
  rewardXp: z.number().int().min(0).max(1_000_000).default(0),
});

const eventSchema = z.object({
  eventKey: z.string().regex(/^[a-z0-9-]{3,80}$/), nameAr: z.string().trim().min(2).max(80),
  descriptionAr: z.string().trim().min(2).max(300), startsAt: z.string().datetime(), endsAt: z.string().datetime(),
  config: z.record(z.string(), z.unknown()).default({}), isActive: z.boolean().default(true),
  rewards: z.array(eventRewardSchema).max(10).default([]),
});

adminRoutes.get('/admin/events', async (c) => c.json({ events: await all(c.env.DB, 'SELECT * FROM events ORDER BY starts_at DESC') }));
adminRoutes.get('/admin/events/:id/rewards', async (c) => c.json({ rewards: await all(c.env.DB, 'SELECT * FROM event_rewards WHERE event_id = ? ORDER BY created_at', c.req.param('id')) }));
adminRoutes.post('/admin/events/:id/rewards', async (c) => {
  const input = eventRewardSchema.parse(await c.req.json());
  const event = await one(c.env.DB, 'SELECT id FROM events WHERE id = ?', c.req.param('id'));
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'الحدث غير موجود.');
  const id = randomId('event-reward-');
  const inserted = await run(c.env.DB, `INSERT INTO event_rewards (id, event_id, name_ar, metric, goal, reward_coins, reward_gems, reward_xp, is_active)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, 1 WHERE 1 = 1 AND NOT EXISTS (
      SELECT 1 FROM event_rewards WHERE event_id = ? AND metric = ? AND goal = ?
    )`, id, c.req.param('id'), input.nameAr, input.metric, input.goal, input.rewardCoins, input.rewardGems, input.rewardXp, c.req.param('id'), input.metric, input.goal);
  if (inserted.meta.changes !== 1) throw new AppError(409, 'EVENT_REWARD_EXISTS', 'توجد مكافأة بنفس المقياس والهدف في هذا الحدث.');
  await logAdmin(c, 'event.reward.create', 'event_reward', id);
  return c.json({ id }, 201);
});
adminRoutes.patch('/admin/events/:id/rewards/:rewardId', async (c) => {
  const input = eventRewardSchema.parse(await c.req.json());
  const duplicate = await one(c.env.DB, 'SELECT id FROM event_rewards WHERE event_id = ? AND metric = ? AND goal = ? AND id <> ?', c.req.param('id'), input.metric, input.goal, c.req.param('rewardId'));
  if (duplicate) throw new AppError(409, 'EVENT_REWARD_EXISTS', 'توجد مكافأة بنفس المقياس والهدف في هذا الحدث.');
  const result = await run(c.env.DB, 'UPDATE event_rewards SET name_ar = ?, metric = ?, goal = ?, reward_coins = ?, reward_gems = ?, reward_xp = ? WHERE id = ? AND event_id = ?', input.nameAr, input.metric, input.goal, input.rewardCoins, input.rewardGems, input.rewardXp, c.req.param('rewardId'), c.req.param('id'));
  if (result.meta.changes !== 1) throw new AppError(404, 'EVENT_REWARD_NOT_FOUND', 'مكافأة الحدث غير موجودة.');
  await logAdmin(c, 'event.reward.update', 'event_reward', c.req.param('rewardId'));
  return c.json({ ok: true });
});

adminRoutes.post('/admin/events', async (c) => {
  const input = eventSchema.parse(await c.req.json());
  if (input.startsAt >= input.endsAt) throw new AppError(400, 'INVALID_EVENT', 'يجب أن يبدأ الحدث قبل انتهائه.');
  const id = randomId('event-');
  await c.env.DB.batch([
    statement(c.env.DB, 'INSERT INTO events (id, event_key, name_ar, description_ar, starts_at, ends_at, config_json, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, input.eventKey, input.nameAr, input.descriptionAr, input.startsAt, input.endsAt, JSON.stringify(input.config), input.isActive ? 1 : 0),
    ...input.rewards.map((reward) => statement(c.env.DB, `
      INSERT INTO event_rewards (id, event_id, name_ar, metric, goal, reward_coins, reward_gems, reward_xp, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, randomId('event-reward-'), id, reward.nameAr, reward.metric, reward.goal, reward.rewardCoins, reward.rewardGems, reward.rewardXp)),
  ]);
  await logAdmin(c, 'event.create', 'event', id, { rewards: input.rewards.length });
  return c.json({ id }, 201);
});

adminRoutes.patch('/admin/events/:id', async (c) => {
  const id = c.req.param('id');
  const input = eventSchema.omit({ rewards: true }).partial().parse(await c.req.json());
  const fields: string[] = [];
  const values: Array<string | number> = [];
  const mapping: Record<string, string> = { eventKey: 'event_key', nameAr: 'name_ar', descriptionAr: 'description_ar', startsAt: 'starts_at', endsAt: 'ends_at', isActive: 'is_active' };
  for (const [key, column] of Object.entries(mapping)) {
    const value = input[key as keyof typeof input];
    if (value === undefined) continue;
    fields.push(`${column} = ?`);
    values.push(typeof value === 'boolean' ? (value ? 1 : 0) : value as string);
  }
  if (input.config) { fields.push('config_json = ?'); values.push(JSON.stringify(input.config)); }
  if (fields.length === 0) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  if (fields.length > 0) {
    const result = await run(c.env.DB, `UPDATE events SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...values, nowIso(), id);
    if (result.meta.changes !== 1) throw new AppError(404, 'EVENT_NOT_FOUND', 'الحدث غير موجود.');
  }
  await logAdmin(c, 'event.update', 'event', id);
  return c.json({ ok: true });
});

adminRoutes.get('/admin/elements', async (c) => {
  const rows = await all<{ from_element: Element; to_element: Element; multiplier: number }>(c.env.DB, 'SELECT from_element, to_element, multiplier FROM element_advantages ORDER BY from_element, to_element');
  return c.json({ advantages: rows.map((row) => ({ from: row.from_element, to: row.to_element, multiplier: row.multiplier })) });
});

adminRoutes.put('/admin/elements', async (c) => {
  const schema = z.object({ advantages: z.array(z.object({ from: z.enum(ELEMENTS), to: z.enum(ELEMENTS), multiplier: z.number().min(0.5).max(3) })).max(81) });
  const input = schema.parse(await c.req.json());
  const pairs = input.advantages.map((entry) => `${entry.from}:${entry.to}`);
  if (new Set(pairs).size !== pairs.length) throw new AppError(400, 'DUPLICATE_ELEMENT_ADVANTAGE', 'لا يمكن تكرار زوج العناصر نفسه.');
  await c.env.DB.batch([
    statement(c.env.DB, 'DELETE FROM element_advantages'),
    ...input.advantages.map((entry) => statement(c.env.DB, 'INSERT INTO element_advantages (from_element, to_element, multiplier) VALUES (?, ?, ?)', entry.from, entry.to, entry.multiplier)),
  ]);
  await logAdmin(c, 'config.elements', 'config', null, { count: input.advantages.length });
  return c.json({ ok: true });
});

const allowedConfigKeys = new Set([
  'battle.starting_energy', 'battle.max_energy', 'battle.opening_hand_size', 'battle.max_hand_size', 'battle.critical_chance',
  'rewards.pve_win_coins', 'rewards.pve_win_gems', 'rewards.pve_win_xp', 'rewards.pve_loss_coins', 'rewards.pve_loss_xp',
  'rewards.ranked_win_coins', 'rewards.ranked_win_gems', 'rewards.ranked_win_xp', 'rewards.ranked_loss_coins', 'rewards.ranked_loss_xp',
  'rewards.tournament_win_coins', 'rewards.tournament_win_gems', 'rewards.tournament_win_xp', 'rewards.tournament_loss_coins', 'rewards.tournament_loss_xp',
  'ranked.rating_win_delta', 'ranked.rating_loss_delta',
  'rewards.daily_base_coins', 'rewards.daily_base_gems', 'rewards.daily_base_xp', 'economy.starter_coins', 'economy.starter_gems',
]);

adminRoutes.get('/admin/config', async (c) => {
  const rows = await all<{ config_key: string; value_json: string }>(c.env.DB, 'SELECT config_key, value_json FROM game_config ORDER BY config_key');
  return c.json({ config: Object.fromEntries(rows.map((row) => [row.config_key, JSON.parse(row.value_json)])) });
});

adminRoutes.put('/admin/config', async (c) => {
  const schema = z.record(z.string(), z.number().finite());
  const input = schema.parse(await c.req.json());
  for (const [key, value] of Object.entries(input)) {
    if (!allowedConfigKeys.has(key)) throw new AppError(400, 'INVALID_CONFIG_KEY', `مفتاح الإعداد غير معروف: ${key}`);
    if (key === 'battle.critical_chance' && (value < 0 || value > 1)) throw new AppError(400, 'INVALID_CONFIG_VALUE', 'نسبة الضربة الحرجة يجب أن تكون بين صفر وواحد.');
    if (key === 'ranked.rating_loss_delta' && (!Number.isInteger(value) || value > 0)) throw new AppError(400, 'INVALID_CONFIG_VALUE', 'تغيير تقييم الخسارة يجب أن يكون عددًا صحيحًا سالبًا أو صفرًا.');
    if (!['battle.critical_chance', 'ranked.rating_loss_delta'].includes(key) && (!Number.isInteger(value) || value < 0)) throw new AppError(400, 'INVALID_CONFIG_VALUE', 'قيمة الإعداد يجب أن تكون عددًا صحيحًا غير سالب.');
  }
  await c.env.DB.batch(Object.entries(input).map(([key, value]) => statement(c.env.DB, `
    INSERT INTO game_config (config_key, value_json) VALUES (?, ?)
    ON CONFLICT(config_key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `, key, JSON.stringify(value))));
  await logAdmin(c, 'config.update', 'config', null, input);
  return c.json({ ok: true });
});

const announcementSchema = z.object({ titleAr: z.string().trim().min(2).max(120), bodyAr: z.string().trim().min(2).max(2000), isPublished: z.boolean().default(false) });

adminRoutes.get('/admin/announcements', async (c) => c.json({ announcements: await all(c.env.DB, 'SELECT * FROM announcements ORDER BY created_at DESC') }));

adminRoutes.post('/admin/announcements', async (c) => {
  const input = announcementSchema.parse(await c.req.json());
  const id = randomId('announcement-');
  await run(c.env.DB, 'INSERT INTO announcements (id, title_ar, body_ar, is_published, published_at) VALUES (?, ?, ?, ?, ?)',
    id, input.titleAr, input.bodyAr, input.isPublished ? 1 : 0, input.isPublished ? nowIso() : null);
  await logAdmin(c, 'announcement.create', 'announcement', id);
  return c.json({ id }, 201);
});

adminRoutes.patch('/admin/announcements/:id', async (c) => {
  const id = c.req.param('id');
  const input = announcementSchema.partial().parse(await c.req.json());
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  if (input.titleAr !== undefined) { fields.push('title_ar = ?'); values.push(input.titleAr); }
  if (input.bodyAr !== undefined) { fields.push('body_ar = ?'); values.push(input.bodyAr); }
  if (input.isPublished !== undefined) { fields.push('is_published = ?'); values.push(input.isPublished ? 1 : 0); fields.push('published_at = ?'); values.push(input.isPublished ? nowIso() : null); }
  if (fields.length === 0) throw new AppError(400, 'NO_CHANGES', 'لا توجد تغييرات.');
  fields.push('updated_at = ?'); values.push(nowIso());
  const result = await run(c.env.DB, `UPDATE announcements SET ${fields.join(', ')} WHERE id = ?`, ...values, id);
  if (result.meta.changes !== 1) throw new AppError(404, 'ANNOUNCEMENT_NOT_FOUND', 'الإعلان غير موجود.');
  await logAdmin(c, 'announcement.update', 'announcement', id);
  return c.json({ ok: true });
});

adminRoutes.get('/admin/updates', async (c) => c.json({ updates: await all(c.env.DB, 'SELECT * FROM updates ORDER BY published_at DESC') }));

adminRoutes.post('/admin/updates', async (c) => {
  const schema = z.object({ version: z.string().regex(/^[0-9]+\.[0-9]+\.[0-9]+$/), titleAr: z.string().trim().min(2).max(120), notesAr: z.string().trim().min(2).max(3000) });
  const input = schema.parse(await c.req.json());
  const id = randomId('update-');
  await run(c.env.DB, 'INSERT INTO updates (id, version, title_ar, notes_ar) VALUES (?, ?, ?, ?)', id, input.version, input.titleAr, input.notesAr);
  await logAdmin(c, 'update.create', 'update', id);
  return c.json({ id }, 201);
});

adminRoutes.get('/admin/logs', async (c) => {
  const rows = await all<{ metadataJson: string } & Record<string, unknown>>(c.env.DB, `
    SELECT al.id, al.action, al.entity_type AS entityType, al.entity_id AS entityId, al.metadata_json AS metadataJson,
      al.created_at AS createdAt, u.display_name_ar AS actorName
    FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id ORDER BY al.id DESC LIMIT 200
  `);
  return c.json({ logs: rows.map((row) => ({ ...row, metadata: JSON.parse(row.metadataJson) })) });
});

export { adminRoutes };
