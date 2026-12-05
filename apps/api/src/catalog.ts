import type { BattleCardSnapshot, CardType, CardView, Element, Rarity, SkillView } from '@legendary/contracts';
import type { ElementAdvantage } from '@legendary/game-engine';
import type { Env } from './types.js';
import { all, one } from './db.js';

interface CardRow {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  card_type: CardType;
  rarity: Rarity;
  element: Element;
  hp: number;
  atk: number;
  def: number;
  energy_cost: number;
  image_key: string | null;
  image_alt_ar: string;
  is_published: number;
  version: number;
}

interface SkillRow {
  id: string;
  skill_key: string;
  name_ar: string;
  description_ar: string;
  effect_type: SkillView['effectType'];
  power: number;
  energy_cost: number;
  cooldown: number;
  target: SkillView['target'];
  element: Element | null;
  status_effect: SkillView['statusEffect'];
  status_duration: number;
  status_power: number;
  buff_stat: SkillView['buffStat'];
}

export interface GameSettings {
  startingEnergy: number;
  maxEnergy: number;
  openingHandSize: number;
  maxHandSize: number;
  criticalChance: number;
  pveWinCoins: number;
  pveWinGems: number;
  pveWinXp: number;
  pveLossCoins: number;
  pveLossXp: number;
  rankedWinCoins: number;
  rankedWinGems: number;
  rankedWinXp: number;
  rankedLossCoins: number;
  rankedLossXp: number;
  tournamentWinCoins: number;
  tournamentWinGems: number;
  tournamentWinXp: number;
  tournamentLossCoins: number;
  tournamentLossXp: number;
  ratingWinDelta: number;
  ratingLossDelta: number;
  dailyBaseCoins: number;
  dailyBaseGems: number;
  dailyBaseXp: number;
  starterCoins: number;
  starterGems: number;
}

function mapSkill(row: SkillRow): SkillView {
  return {
    id: row.id,
    key: row.skill_key,
    nameAr: row.name_ar,
    descriptionAr: row.description_ar,
    effectType: row.effect_type,
    power: row.power,
    energyCost: row.energy_cost,
    cooldown: row.cooldown,
    target: row.target,
    element: row.element,
    statusEffect: row.status_effect,
    statusDuration: row.status_duration,
    statusPower: row.status_power,
    buffStat: row.buff_stat,
  };
}

function mapCard(row: CardRow, skills: SkillView[]): CardView {
  return {
    id: row.id,
    slug: row.slug,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    descriptionAr: row.description_ar,
    cardType: row.card_type,
    rarity: row.rarity,
    element: row.element,
    hp: row.hp,
    atk: row.atk,
    def: row.def,
    energyCost: row.energy_cost,
    imageKey: row.image_key,
    imageAltAr: row.image_alt_ar,
    isPublished: row.is_published === 1,
    version: row.version,
    skills,
  };
}

export function cardImageUrl(card: Pick<CardView, 'imageKey'>): string | null {
  return card.imageKey ? `/api/v1/images/${card.imageKey.split('/').map(encodeURIComponent).join('/')}` : null;
}

export function toBattleCard(card: CardView): BattleCardSnapshot {
  return {
    id: card.id,
    slug: card.slug,
    nameAr: card.nameAr,
    cardType: card.cardType,
    rarity: card.rarity,
    element: card.element,
    hp: card.hp,
    atk: card.atk,
    def: card.def,
    energyCost: card.energyCost,
    skills: card.skills,
  };
}

export async function invalidateCatalog(env: Env): Promise<void> {
  await env.CACHE.delete('catalog:v1');
}

export async function getPublishedCards(env: Env, forceRefresh = false): Promise<CardView[]> {
  if (!forceRefresh) {
    const cached = await env.CACHE.get('catalog:v1', 'json');
    if (cached) return cached as CardView[];
  }
  const rows = await env.DB.prepare(`
    SELECT * FROM cards
    WHERE is_published = 1 AND archived_at IS NULL
    ORDER BY CASE rarity WHEN 'mythic' THEN 5 WHEN 'legendary' THEN 4 WHEN 'epic' THEN 3 WHEN 'rare' THEN 2 ELSE 1 END DESC, name_ar
  `).all<CardRow>();
  const byCard = new Map<string, SkillView[]>();
  const joined = await env.DB.prepare(`
    SELECT s.*, cs.card_id FROM skills s
    JOIN card_skills cs ON cs.skill_id = s.id
    JOIN cards c ON c.id = cs.card_id
    WHERE c.is_published = 1 AND c.archived_at IS NULL AND s.is_published = 1
    ORDER BY cs.card_id, cs.slot
  `).all<SkillRow & { card_id: string }>();
  for (const row of joined.results) {
    const list = byCard.get(row.card_id) ?? [];
    list.push(mapSkill(row));
    byCard.set(row.card_id, list);
  }
  const cards = rows.results.map((row) => mapCard(row, byCard.get(row.id) ?? []));
  const ttl = Math.max(5, Number(env.CARD_CACHE_TTL_SECONDS ?? 60));
  await env.CACHE.put('catalog:v1', JSON.stringify(cards), { expirationTtl: ttl });
  return cards;
}

export async function getCardById(env: Env, id: string): Promise<CardView | null> {
  const row = await one<CardRow>(env.DB, 'SELECT * FROM cards WHERE id = ?', id);
  if (!row) return null;
  const skills = await all<SkillRow & { card_id: string }>(env.DB, `
    SELECT s.*, cs.card_id FROM skills s JOIN card_skills cs ON cs.skill_id = s.id
    WHERE cs.card_id = ? AND s.is_published = 1 ORDER BY cs.slot
  `, id);
  return mapCard(row, skills.map(mapSkill));
}

export async function getCardBySlug(env: Env, slug: string): Promise<CardView | null> {
  const row = await one<CardRow>(env.DB, 'SELECT * FROM cards WHERE slug = ? AND is_published = 1 AND archived_at IS NULL', slug);
  if (!row) return null;
  const skills = await all<SkillRow>(env.DB, `
    SELECT s.* FROM skills s JOIN card_skills cs ON cs.skill_id = s.id
    WHERE cs.card_id = ? AND s.is_published = 1 ORDER BY cs.slot
  `, row.id);
  return mapCard(row, skills.map(mapSkill));
}

export async function getAdvantages(env: Env): Promise<ElementAdvantage[]> {
  return all<{ from_element: Element; to_element: Element; multiplier: number }>(env.DB, 'SELECT from_element, to_element, multiplier FROM element_advantages')
    .then((rows) => rows.map((row) => ({ from: row.from_element, to: row.to_element, multiplier: row.multiplier })));
}

export async function getGameSettings(env: Env): Promise<GameSettings> {
  const rows = await all<{ config_key: string; value_json: string }>(env.DB, 'SELECT config_key, value_json FROM game_config');
  const values = new Map(rows.map((row) => [row.config_key, Number(JSON.parse(row.value_json))]));
  const value = (key: string, fallback: number): number => {
    const parsed = values.get(key);
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
  };
  return {
    startingEnergy: value('battle.starting_energy', 2),
    maxEnergy: value('battle.max_energy', 6),
    openingHandSize: value('battle.opening_hand_size', 3),
    maxHandSize: value('battle.max_hand_size', 5),
    criticalChance: value('battle.critical_chance', 0.1),
    pveWinCoins: value('rewards.pve_win_coins', 80),
    pveWinGems: value('rewards.pve_win_gems', 2),
    pveWinXp: value('rewards.pve_win_xp', 60),
    pveLossCoins: value('rewards.pve_loss_coins', 20),
    pveLossXp: value('rewards.pve_loss_xp', 20),
    rankedWinCoins: value('rewards.ranked_win_coins', 100),
    rankedWinGems: value('rewards.ranked_win_gems', 3),
    rankedWinXp: value('rewards.ranked_win_xp', 70),
    rankedLossCoins: value('rewards.ranked_loss_coins', 25),
    rankedLossXp: value('rewards.ranked_loss_xp', 25),
    tournamentWinCoins: value('rewards.tournament_win_coins', 120),
    tournamentWinGems: value('rewards.tournament_win_gems', 3),
    tournamentWinXp: value('rewards.tournament_win_xp', 80),
    tournamentLossCoins: value('rewards.tournament_loss_coins', 30),
    tournamentLossXp: value('rewards.tournament_loss_xp', 30),
    ratingWinDelta: value('ranked.rating_win_delta', 25),
    ratingLossDelta: value('ranked.rating_loss_delta', -15),
    dailyBaseCoins: value('rewards.daily_base_coins', 100),
    dailyBaseGems: value('rewards.daily_base_gems', 2),
    dailyBaseXp: value('rewards.daily_base_xp', 30),
    starterCoins: value('economy.starter_coins', 300),
    starterGems: value('economy.starter_gems', 10),
  };
}
