import type { BattleAction, BattleContext, BattleMode, BattleState, CardView } from '@legendary/contracts';
import { createBattle, performAction, type BattleParticipantInput } from '@legendary/game-engine';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { all, nowIso, one, randomId, statement } from './db.js';
import { getAdvantages, getGameSettings, getPublishedCards, toBattleCard } from './catalog.js';
import { checkAchievements, grantReward, updateMissionProgress } from './players.js';
import { settleCampaignBattle } from './campaign-service.js';

interface BattleRow {
  id: string;
  mode: 'pve' | 'pvp' | 'ranked';
  game_mode: BattleMode;
  status: 'active' | 'finished' | 'abandoned';
  current_turn: number;
  active_player_id: string | null;
  winner_id: string | null;
  state_json: string;
  version: number;
}

export interface LoadedDeck {
  id: string;
  cards: CardView[];
  monsters: CardView[];
  support: CardView[];
}

export async function loadDeck(env: Env, userId: string, deckId: string): Promise<LoadedDeck> {
  const deck = await one<{ id: string; name_ar: string }>(env.DB, 'SELECT id, name_ar FROM decks WHERE id = ? AND user_id = ?', deckId, userId);
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'الفريق غير موجود.');
  const rows = await all<{ card_id: string; is_monster: number }>(env.DB, `
    SELECT card_id, is_monster FROM deck_cards WHERE deck_id = ? ORDER BY slot
  `, deckId);
  const catalog = await getPublishedCards(env);
  const byId = new Map(catalog.map((card) => [card.id, card]));
  const cards = rows.map((row) => {
    const card = byId.get(row.card_id);
    if (!card) throw new AppError(409, 'CARD_UNAVAILABLE', 'تحتوي المجموعة على بطاقة لم تعد متاحة. عدّل الفريق.');
    return card;
  });
  const monsters = cards.filter((card) => card.cardType === 'monster');
  const support = cards.filter((card) => card.cardType !== 'monster');
  if (monsters.length !== 3 || support.length > 4) throw new AppError(409, 'INVALID_DECK', 'الفريق يجب أن يحتوي ثلاثة وحوش وأربع بطاقات دعم كحد أقصى.');
  return { id: deck.id, cards, monsters, support };
}

export async function participantFromDeck(deck: LoadedDeck, id: string, nameAr: string): Promise<BattleParticipantInput> {
  return {
    id,
    nameAr,
    monsters: deck.monsters.map(toBattleCard),
    support: deck.support.map(toBattleCard),
  };
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? Date.now();
}

function pickRandom<T>(items: T[]): T {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return items[value % items.length] as T;
}

async function makePveOpponent(env: Env, playerLevel: number, difficulty: 'easy' | 'normal' | 'hard'): Promise<BattleParticipantInput> {
  const cards = await getPublishedCards(env);
  const monsters = cards.filter((card) => card.cardType === 'monster');
  const support = cards.filter((card) => card.cardType !== 'monster');
  if (monsters.length < 3 || support.length < 4) throw new AppError(503, 'CATALOG_NOT_READY', 'محتوى اللعبة غير جاهز بعد.');
  const ranked = [...monsters].sort((a, b) => (b.hp + b.atk * 2 + b.def) - (a.hp + a.atk * 2 + a.def));
  const offset = difficulty === 'easy' ? Math.min(ranked.length - 3, 3 + Math.floor(playerLevel / 4))
    : difficulty === 'hard' ? Math.min(ranked.length - 3, Math.max(0, Math.floor(playerLevel / 3)))
      : Math.min(ranked.length - 3, Math.floor(playerLevel / 5));
  const pool = ranked.slice(offset, offset + Math.min(6, ranked.length));
  const chosen: CardView[] = [];
  while (chosen.length < 3) {
    const candidate = pickRandom(pool);
    if (!chosen.some((card) => card.id === candidate.id)) chosen.push(candidate);
  }
  const scale = (difficulty === 'easy' ? 0.82 : difficulty === 'hard' ? 1.18 : 1) * (1 + Math.min(0.25, playerLevel * 0.012));
  const snapshots = chosen.map((card) => {
    const snapshot = toBattleCard(card);
    return { ...snapshot, hp: Math.round(snapshot.hp * scale), atk: Math.round(snapshot.atk * scale), def: Math.round(snapshot.def * scale) };
  });
  const chosenSupport: CardView[] = [];
  while (chosenSupport.length < 4) {
    const candidate = pickRandom(support);
    if (!chosenSupport.some((card) => card.id === candidate.id)) chosenSupport.push(candidate);
  }
  const labels = { easy: 'مبتدئ', normal: 'متحدٍ', hard: 'محترف' } as const;
  return { id: `ai-${difficulty}`, nameAr: `خصم ${labels[difficulty]}`, monsters: snapshots, support: chosenSupport.map(toBattleCard) };
}

export type AiBattleMode = 'pve' | 'campaign' | 'training';

async function createAiBattle(
  env: Env,
  userId: string,
  playerNameAr: string,
  deckId: string,
  difficulty: 'easy' | 'normal' | 'hard',
  mode: AiBattleMode,
  context?: BattleContext,
  enemyLevel?: number,
): Promise<BattleState> {
  const active = await one<{ id: string }>(env.DB, `
    SELECT b.id FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
    WHERE bp.user_id = ? AND b.status = 'active' AND b.game_mode = ? LIMIT 1
  `, userId, mode);
  if (active) throw new AppError(409, 'ACTIVE_BATTLE_EXISTS', 'لديك معركة نشطة في هذا الوضع. أكملها قبل بدء معركة جديدة.');
  const [deck, user, settings, advantages] = await Promise.all([
    loadDeck(env, userId, deckId),
    one<{ level: number }>(env.DB, 'SELECT level FROM users WHERE id = ?', userId),
    getGameSettings(env),
    getAdvantages(env),
  ]);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'اللاعب غير موجود.');
  const opponent = await makePveOpponent(env, enemyLevel ?? user.level, difficulty);
  const id = randomId('battle-');
  const state = createBattle({
    id,
    mode,
    context,
    seed: randomSeed(),
    players: [await participantFromDeck(deck, userId, playerNameAr), opponent],
    advantages,
    settings: {
      startingEnergy: settings.startingEnergy,
      maxEnergy: settings.maxEnergy,
      openingHandSize: settings.openingHandSize,
      maxHandSize: settings.maxHandSize,
      criticalChance: settings.criticalChance,
    },
  });
  const created = await env.DB.batch([
    statement(env.DB, `
      INSERT INTO battles (id, mode, game_mode, campaign_stage_id, seed, current_turn, active_player_id, state_json, version, pve_difficulty)
      SELECT ?, 'pve', ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
        WHERE bp.user_id = ? AND b.status = 'active' AND b.game_mode = ?
      )
    `, id, mode, context?.campaignStageId ?? null, state.seed, state.turn, state.activePlayerId, JSON.stringify(state), state.version, difficulty, userId, mode),
    statement(env.DB, `
      INSERT INTO battle_players (battle_id, user_id, slot, is_ai, display_name_ar, team_json)
      VALUES (?, ?, 0, 0, ?, ?)
    `, id, userId, playerNameAr, JSON.stringify(state.players[0].team)),
    statement(env.DB, `
      INSERT INTO battle_players (battle_id, user_id, slot, is_ai, display_name_ar, team_json)
      VALUES (?, NULL, 1, 1, ?, ?)
    `, id, opponent.nameAr, JSON.stringify(state.players[1].team)),
  ]);
  if (!created[0] || created[0].meta.changes !== 1) {
    throw new AppError(409, 'ACTIVE_BATTLE_EXISTS', 'لديك معركة نشطة في هذا الوضع. أكملها قبل بدء معركة جديدة.');
  }
  return state;
}

export async function createPveBattle(
  env: Env,
  userId: string,
  playerNameAr: string,
  deckId: string,
  difficulty: 'easy' | 'normal' | 'hard',
): Promise<BattleState> {
  return createAiBattle(env, userId, playerNameAr, deckId, difficulty, 'pve');
}

export async function createTrainingBattle(
  env: Env,
  userId: string,
  playerNameAr: string,
  deckId: string,
  difficulty: 'easy' | 'normal' | 'hard',
): Promise<BattleState> {
  return createAiBattle(env, userId, playerNameAr, deckId, difficulty, 'training');
}

export async function createCampaignBattle(
  env: Env,
  userId: string,
  playerNameAr: string,
  deckId: string,
  stage: { id: string; difficulty: 'easy' | 'normal' | 'hard'; enemyLevel: number },
): Promise<BattleState> {
  return createAiBattle(env, userId, playerNameAr, deckId, stage.difficulty, 'campaign', { campaignStageId: stage.id }, stage.enemyLevel);
}

export async function getBattleForUser(env: Env, battleId: string, userId: string): Promise<BattleState> {
  const row = await one<BattleRow>(env.DB, `
    SELECT b.id, b.mode, b.game_mode, b.status, b.current_turn, b.active_player_id, b.winner_id, b.state_json, b.version
    FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
    WHERE b.id = ? AND bp.user_id = ?
  `, battleId, userId);
  if (!row) throw new AppError(404, 'BATTLE_NOT_FOUND', 'المعركة غير موجودة.');
  return JSON.parse(row.state_json) as BattleState;
}

async function settlePveBattle(env: Env, state: BattleState, humanUserId: string): Promise<void> {
  if (state.status !== 'finished') return;
  const settings = await getGameSettings(env);
  const won = state.winnerId === humanUserId;
  const reward = won
    ? { coins: settings.pveWinCoins, gems: settings.pveWinGems, xp: settings.pveWinXp }
    : { coins: settings.pveLossCoins, gems: 0, xp: settings.pveLossXp };
  const applied = await grantReward(env, humanUserId, 'pve_battle', state.id, reward, { won, mode: state.mode });
  if (applied) {
    await env.DB.prepare('UPDATE users SET wins = wins + ?, losses = losses + ?, updated_at = ? WHERE id = ?')
      .bind(won ? 1 : 0, won ? 0 : 1, nowIso(), humanUserId).run();
    if (won) await updateMissionProgress(env, humanUserId, 'pve_wins', 1);
  }
  await checkAchievements(env, humanUserId);
}

function runAiTurn(initial: BattleState, advantages: Awaited<ReturnType<typeof getAdvantages>>): BattleState {
  let state = initial;
  let actions = 0;
  while (state.status === 'active' && state.activePlayerId.startsWith('ai-') && actions < 4) {
    actions += 1;
    const ai = state.players.find((player) => player.id === state.activePlayerId);
    const enemy = state.players.find((player) => player.id !== state.activePlayerId);
    if (!ai || !enemy) break;
    const unit = ai.team[ai.activeIndex];
    const target = enemy.team[enemy.activeIndex];
    if (!unit || !target) break;
    const usableSkill = unit.skills
      .filter((skill) => skill.cooldownRemaining === 0 && skill.energyCost <= ai.energy && ['damage', 'status', 'buff'].includes(skill.effectType))
      .sort((a, b) => b.power - a.power)[0];
    const supportCard = ai.supportCards.find((card) => ai.hand.includes(card.id) && card.energyCost <= ai.energy && card.skills[0]?.effectType === 'damage');
    if (usableSkill) {
      state = performAction(state, ai.id, { type: 'skill', skillId: usableSkill.id, targetUid: target.uid }, advantages);
    } else if (supportCard) {
      state = performAction(state, ai.id, { type: 'play_card', cardId: supportCard.id, targetUid: target.uid }, advantages);
    } else {
      state = performAction(state, ai.id, { type: 'attack', targetUid: target.uid }, advantages);
      if (state.status === 'active') state = performAction(state, ai.id, { type: 'end_turn' }, advantages);
    }
  }
  if (state.status === 'active' && state.activePlayerId.startsWith('ai-')) {
    state = performAction(state, state.activePlayerId, { type: 'end_turn' }, advantages);
  }
  return state;
}

export async function applyPveAction(env: Env, battleId: string, userId: string, action: BattleAction): Promise<BattleState> {
  const current = await getBattleForUser(env, battleId, userId);
  if (!['pve', 'campaign', 'training'].includes(current.mode)) throw new AppError(409, 'WRONG_BATTLE_MODE', 'هذه المعركة لا تستخدم وضعًا فرديًا.');
  if (current.status === 'finished') {
    if (current.mode === 'pve') await settlePveBattle(env, current, userId);
    if (current.mode === 'campaign') await settleCampaignBattle(env, current, userId);
    return current;
  }
  if (current.status !== 'active') return current;
  const advantages = await getAdvantages(env);
  let state = performAction(current, userId, action, advantages);
  if (state.status === 'active' && state.activePlayerId.startsWith('ai-')) {
    state = runAiTurn(state, advantages);
  }
  const finishedAt = state.status === 'finished' ? nowIso() : null;
  const results = await env.DB.batch([
    statement(env.DB, `
      INSERT INTO battle_actions (battle_id, actor_user_id, turn_number, action_type, payload_json, result_json)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM battles WHERE id = ? AND version = ? AND status = 'active'
      )
    `, battleId, userId, current.turn, action.type, JSON.stringify(action), JSON.stringify({ version: state.version, status: state.status }), battleId, current.version),
    statement(env.DB, `
      UPDATE battles SET state_json = ?, version = ?, current_turn = ?, active_player_id = ?, winner_id = ?,
        status = ?, finished_at = ?, updated_at = ?
      WHERE id = ? AND version = ? AND status = 'active'
    `, JSON.stringify(state), state.version, state.turn, state.activePlayerId, state.winnerId, state.status, finishedAt, nowIso(), battleId, current.version),
  ]);
  if (!results[1] || results[1].meta.changes !== 1) {
    throw new AppError(409, 'BATTLE_CONFLICT', 'تغيّرت حالة المعركة. حدّث الصفحة قبل إعادة الإجراء.');
  }
  const newEvents = state.log.slice(current.log.length);
  if (newEvents.length > 0) {
    const startSequence = current.log.length + 1;
    await env.DB.batch(newEvents.map((event, index) => statement(env.DB, `
      INSERT INTO battle_events (battle_id, sequence, event_type, message_ar, data_json) VALUES (?, ?, ?, ?, ?)
    `, battleId, startSequence + index, event.kind, event.messageAr, JSON.stringify(event))));
  }
  if (state.mode === 'pve') await settlePveBattle(env, state, userId);
  if (state.mode === 'campaign') await settleCampaignBattle(env, state, userId);
  return state;
}

export async function listBattles(env: Env, userId: string): Promise<Array<{
  id: string; mode: BattleMode; status: BattleRow['status']; currentTurn: number; winnerId: string | null; createdAt: string; finishedAt: string | null;
}>> {
  return all(env.DB, `
    SELECT b.id, b.game_mode AS mode, b.status, b.current_turn AS currentTurn, b.winner_id AS winnerId, b.created_at AS createdAt, b.finished_at AS finishedAt
    FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
    WHERE bp.user_id = ? ORDER BY b.created_at DESC LIMIT 50
  `, userId);
}
