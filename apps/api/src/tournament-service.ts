import type { BattleState, TournamentMatchView, TournamentParticipantView, TournamentView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { loadDeck, participantFromDeck } from './battle-service.js';
import { createBattleRoom } from './room-service.js';
import { grantReward } from './players.js';
import { all, nowIso, one, run, statement } from './db.js';

interface TournamentRow {
  id: string;
  name_ar: string;
  description_ar: string;
  size: number;
  status: 'open' | 'active' | 'finished';
  reward_coins: number;
  reward_gems: number;
  reward_xp: number;
  champion_user_id: string | null;
}

interface ParticipantRow {
  tournament_id: string;
  user_id: string;
  deck_id: string;
  seed: number;
  status: 'joined' | 'eliminated' | 'champion';
  display_name_ar: string;
}

interface MatchRow {
  id: string;
  tournament_id: string;
  round: number;
  slot: number;
  player1_id: string;
  player2_id: string;
  player1_name_ar: string;
  player2_name_ar: string;
  winner_id: string | null;
  battle_id: string | null;
  room_code: string | null;
  status: 'pending' | 'active' | 'finished';
}

async function tournamentRow(env: Env, tournamentId: string): Promise<TournamentRow> {
  const row = await one<TournamentRow>(env.DB, 'SELECT * FROM tournaments WHERE id = ?', tournamentId);
  if (!row) throw new AppError(404, 'TOURNAMENT_NOT_FOUND', 'البطولة غير موجودة.');
  return row;
}

async function createRoundMatches(env: Env, tournamentId: string, round: number, pairs: Array<[string, string]>): Promise<void> {
  if (pairs.length === 0) return;
  await env.DB.batch(pairs.map(([player1Id, player2Id], slot) => statement(env.DB, `
    INSERT INTO tournament_matches (id, tournament_id, round, slot, player1_id, player2_id, status)
    VALUES (?, ?, ?, ?, ?, ?, 'pending')
  `, `match-${crypto.randomUUID()}`, tournamentId, round, slot, player1Id, player2Id)));
}

async function createPendingMatches(env: Env, tournamentId: string): Promise<void> {
  const pending = await all<MatchRow>(env.DB, `
    SELECT tm.*, p1.display_name_ar AS player1_name_ar, p2.display_name_ar AS player2_name_ar
    FROM tournament_matches tm
    JOIN users p1 ON p1.id = tm.player1_id
    JOIN users p2 ON p2.id = tm.player2_id
    WHERE tm.tournament_id = ? AND tm.status = 'pending'
    ORDER BY tm.round, tm.slot
  `, tournamentId);
  for (const match of pending) {
    const [deck1, deck2] = await Promise.all([
      loadDeck(env, match.player1_id, (await one<{ deck_id: string }>(env.DB, 'SELECT deck_id FROM tournament_participants WHERE tournament_id = ? AND user_id = ?', tournamentId, match.player1_id))!.deck_id),
      loadDeck(env, match.player2_id, (await one<{ deck_id: string }>(env.DB, 'SELECT deck_id FROM tournament_participants WHERE tournament_id = ? AND user_id = ?', tournamentId, match.player2_id))!.deck_id),
    ]);
    const room = await createBattleRoom(env, {
      mode: 'tournament',
      affectsRating: false,
      context: { tournamentId, tournamentMatchId: match.id },
      host: { id: match.player1_id, nameAr: match.player1_name_ar, participant: await participantFromDeck(deck1, match.player1_id, match.player1_name_ar) },
      guest: { id: match.player2_id, nameAr: match.player2_name_ar, participant: await participantFromDeck(deck2, match.player2_id, match.player2_name_ar) },
    });
    await run(env.DB, "UPDATE tournament_matches SET status = 'active', battle_id = ?, room_code = ?, updated_at = ? WHERE id = ? AND status = 'pending'",
      room.battle?.id ?? null, room.code, nowIso(), match.id);
  }
}

async function startIfFull(env: Env, tournamentId: string): Promise<void> {
  const tournament = await tournamentRow(env, tournamentId);
  if (tournament.status !== 'open') return;
  const count = await one<{ count: number }>(env.DB, 'SELECT COUNT(*) AS count FROM tournament_participants WHERE tournament_id = ?', tournamentId);
  if ((count?.count ?? 0) < tournament.size) return;
  const started = await run(env.DB, "UPDATE tournaments SET status = 'active', starts_at = ?, updated_at = ? WHERE id = ? AND status = 'open'", nowIso(), nowIso(), tournamentId);
  if (started.meta.changes !== 1) return;
  const participants = await all<ParticipantRow>(env.DB, `
    SELECT tp.*, u.display_name_ar FROM tournament_participants tp JOIN users u ON u.id = tp.user_id
    WHERE tp.tournament_id = ? ORDER BY tp.seed
  `, tournamentId);
  if (participants.length !== tournament.size) {
    await run(env.DB, "UPDATE tournaments SET status = 'open', updated_at = ? WHERE id = ? AND status = 'active'", nowIso(), tournamentId);
    return;
  }
  const pairs: Array<[string, string]> = [];
  for (let index = 0; index < participants.length; index += 2) pairs.push([participants[index]!.user_id, participants[index + 1]!.user_id]);
  await createRoundMatches(env, tournamentId, 0, pairs);
  await createPendingMatches(env, tournamentId);
}

export async function joinTournament(env: Env, userId: string, tournamentId: string, deckId: string): Promise<TournamentView> {
  const tournament = await tournamentRow(env, tournamentId);
  const existing = await one<{ user_id: string }>(env.DB, 'SELECT user_id FROM tournament_participants WHERE tournament_id = ? AND user_id = ?', tournamentId, userId);
  if (existing) return getTournament(env, tournamentId, userId);
  if (tournament.status !== 'open') throw new AppError(409, 'TOURNAMENT_NOT_OPEN', 'البطولة لم تعد مفتوحة للانضمام.');
  const count = await one<{ count: number }>(env.DB, 'SELECT COUNT(*) AS count FROM tournament_participants WHERE tournament_id = ?', tournamentId);
  if ((count?.count ?? 0) >= tournament.size) throw new AppError(409, 'TOURNAMENT_FULL', 'البطولة مكتملة.');
  const active = await one<{ id: string }>(env.DB, `SELECT b.id FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
    WHERE bp.user_id = ? AND b.status = 'active' AND b.game_mode IN ('ranked', 'tournament')
    UNION ALL SELECT t.id FROM tournaments t JOIN tournament_participants tp ON tp.tournament_id = t.id
    WHERE tp.user_id = ? AND tp.status = 'joined' AND t.status = 'active' LIMIT 1`, userId, userId);
  if (active) throw new AppError(409, 'ACTIVE_COMPETITION', 'لديك منافسة نشطة. أكملها قبل الانضمام لبطولة أخرى.');
  await loadDeck(env, userId, deckId);
  const seed = (count?.count ?? 0) + 1;
  const inserted = await run(env.DB, `INSERT INTO tournament_participants (tournament_id, user_id, deck_id, seed)
    SELECT ?, ?, ?, ? WHERE 1 = 1 AND (SELECT COUNT(*) FROM tournament_participants WHERE tournament_id = ?) < ?
    ON CONFLICT(tournament_id, user_id) DO NOTHING`, tournamentId, userId, deckId, seed, tournamentId, tournament.size);
  if (inserted.meta.changes !== 1) {
    if (await one(env.DB, 'SELECT user_id FROM tournament_participants WHERE tournament_id = ? AND user_id = ?', tournamentId, userId)) return getTournament(env, tournamentId, userId);
    throw new AppError(409, 'TOURNAMENT_FULL', 'البطولة مكتملة.');
  }
  await startIfFull(env, tournamentId);
  return getTournament(env, tournamentId, userId);
}

export async function syncTournament(env: Env, tournamentId: string): Promise<void> {
  const tournament = await tournamentRow(env, tournamentId);
  if (tournament.status !== 'active') return;
  await createPendingMatches(env, tournamentId);
  const active = await all<MatchRow>(env.DB, `
    SELECT tm.*, p1.display_name_ar AS player1_name_ar, p2.display_name_ar AS player2_name_ar
    FROM tournament_matches tm JOIN users p1 ON p1.id = tm.player1_id JOIN users p2 ON p2.id = tm.player2_id
    WHERE tm.tournament_id = ? AND tm.status = 'active'
  `, tournamentId);
  for (const match of active) {
    if (!match.battle_id) continue;
    const battle = await one<{ status: string; winner_id: string | null; state_json: string }>(env.DB, 'SELECT status, winner_id, state_json FROM battles WHERE id = ?', match.battle_id);
    if (!battle || battle.status !== 'finished' || !battle.winner_id) continue;
    const claimed = await run(env.DB, "UPDATE tournament_matches SET status = 'finished', winner_id = ?, updated_at = ? WHERE id = ? AND status = 'active'", battle.winner_id, nowIso(), match.id);
    if (claimed.meta.changes !== 1) continue;
    const loser = battle.winner_id === match.player1_id ? match.player2_id : match.player1_id;
    await run(env.DB, "UPDATE tournament_participants SET status = 'eliminated' WHERE tournament_id = ? AND user_id = ? AND status = 'joined'", tournamentId, loser);
  }

  const matches = await all<MatchRow>(env.DB, `
    SELECT tm.*, p1.display_name_ar AS player1_name_ar, p2.display_name_ar AS player2_name_ar
    FROM tournament_matches tm JOIN users p1 ON p1.id = tm.player1_id JOIN users p2 ON p2.id = tm.player2_id
    WHERE tm.tournament_id = ? ORDER BY tm.round, tm.slot
  `, tournamentId);
  const newRoundMatches = await all<{ round: number }>(env.DB, 'SELECT DISTINCT round FROM tournament_matches WHERE tournament_id = ? ORDER BY round', tournamentId);
  const maxRound = newRoundMatches.reduce((max, match) => Math.max(max, match.round), -1);
  for (let round = 0; round <= maxRound; round += 1) {
    const current = matches.filter((match) => match.round === round);
    if (current.length === 0 || !current.every((match) => match.status === 'finished')) continue;
    const nextExists = matches.some((match) => match.round === round + 1);
    if (!nextExists && current.length > 1) {
      const winners = current.sort((a, b) => a.slot - b.slot).map((match) => match.winner_id).filter((id): id is string => Boolean(id));
      const pairs: Array<[string, string]> = [];
      for (let index = 0; index < winners.length; index += 2) pairs.push([winners[index]!, winners[index + 1]!]);
      await createRoundMatches(env, tournamentId, round + 1, pairs);
      await createPendingMatches(env, tournamentId);
    }
  }

  const finalMatches = matches.filter((match) => match.round === maxRound);
  if (maxRound >= 0 && finalMatches.length === 1 && finalMatches[0]?.status === 'finished' && finalMatches[0]?.winner_id) {
    const champion = finalMatches[0].winner_id;
    await run(env.DB, "UPDATE tournaments SET status = 'finished', champion_user_id = ?, finished_at = ?, updated_at = ? WHERE id = ? AND status = 'active'", champion, nowIso(), nowIso(), tournamentId);
    await run(env.DB, "UPDATE tournament_participants SET status = 'champion' WHERE tournament_id = ? AND user_id = ?", tournamentId, champion);
    await grantReward(env, champion, 'tournament', tournamentId, {
      coins: tournament.reward_coins, gems: tournament.reward_gems, xp: tournament.reward_xp,
    }, { mode: 'tournament', placement: 1 });
  }
}

export async function getTournament(env: Env, tournamentId: string, userId?: string): Promise<TournamentView> {
  await syncTournament(env, tournamentId);
  const tournament = await tournamentRow(env, tournamentId);
  const [participants, matches, count] = await Promise.all([
    all<ParticipantRow>(env.DB, `
      SELECT tp.*, u.display_name_ar FROM tournament_participants tp JOIN users u ON u.id = tp.user_id
      WHERE tp.tournament_id = ? ORDER BY tp.seed
    `, tournamentId),
    all<MatchRow>(env.DB, `
      SELECT tm.*, p1.display_name_ar AS player1_name_ar, p2.display_name_ar AS player2_name_ar
      FROM tournament_matches tm JOIN users p1 ON p1.id = tm.player1_id JOIN users p2 ON p2.id = tm.player2_id
      WHERE tm.tournament_id = ? ORDER BY tm.round, tm.slot
    `, tournamentId),
    one<{ count: number }>(env.DB, 'SELECT COUNT(*) AS count FROM tournament_participants WHERE tournament_id = ?', tournamentId),
  ]);
  return {
    id: tournament.id,
    nameAr: tournament.name_ar,
    descriptionAr: tournament.description_ar,
    size: tournament.size,
    status: tournament.status,
    rewardCoins: tournament.reward_coins,
    rewardGems: tournament.reward_gems,
    rewardXp: tournament.reward_xp,
    championUserId: tournament.champion_user_id,
    participantCount: count?.count ?? 0,
    joined: Boolean(userId && participants.some((entry) => entry.user_id === userId)),
    participants: participants.map((entry) => ({
      userId: entry.user_id,
      displayNameAr: entry.display_name_ar,
      seed: entry.seed,
      status: entry.status,
    })),
    matches: matches.map((match) => ({
      id: match.id,
      round: match.round,
      slot: match.slot,
      player1Id: match.player1_id,
      player2Id: match.player2_id,
      player1NameAr: match.player1_name_ar,
      player2NameAr: match.player2_name_ar,
      winnerId: match.winner_id,
      battleId: match.battle_id,
      roomCode: match.room_code,
      status: match.status,
    })),
  };
}

export async function listTournaments(env: Env, userId?: string): Promise<TournamentView[]> {
  const rows = await all<{ id: string }>(env.DB, 'SELECT id FROM tournaments ORDER BY created_at DESC LIMIT 30');
  return Promise.all(rows.map((row) => getTournament(env, row.id, userId)));
}

export async function createTournament(env: Env, input: {
  nameAr: string; descriptionAr: string; size: 4 | 8; rewardCoins: number; rewardGems: number; rewardXp: number;
}): Promise<string> {
  const id = `tournament-${crypto.randomUUID()}`;
  await run(env.DB, `
    INSERT INTO tournaments (id, name_ar, description_ar, size, status, reward_coins, reward_gems, reward_xp, starts_at)
    VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?)
  `, id, input.nameAr, input.descriptionAr, input.size, input.rewardCoins, input.rewardGems, input.rewardXp, nowIso());
  return id;
}
