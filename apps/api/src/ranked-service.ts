import type { BattleState, RankedQueueView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { loadDeck, participantFromDeck } from './battle-service.js';
import { createBattleRoom } from './room-service.js';
import { getGameSettings } from './catalog.js';
import { settleRankedBattle } from './settlement.js';
import { nowIso, one, run, statement } from './db.js';

interface QueueRow {
  user_id: string;
  deck_id: string;
  rating: number;
  status: 'waiting' | 'matched';
  room_code: string | null;
  battle_id: string | null;
  joined_at: string;
}

async function queueRow(env: Env, userId: string): Promise<QueueRow | null> {
  return one<QueueRow>(env.DB, 'SELECT * FROM ranked_queue WHERE user_id = ?', userId);
}

async function matchedResult(env: Env, userId: string, row: QueueRow): Promise<RankedQueueView> {
  if (!row.room_code) return { status: 'matched', rating: row.rating };
  const stub = env.BATTLE_ROOMS.get(env.BATTLE_ROOMS.idFromName(row.room_code));
  const response = await stub.fetch('https://battle-room/state', { headers: { 'x-user-id': userId } });
  const body = await response.json() as { battle?: BattleState };
  if (!response.ok) throw new AppError(409, 'RANKED_ROOM_UNAVAILABLE', 'مباراة Ranked غير متاحة حاليًا.');
  if (body.battle?.status === 'finished') {
    await settleRankedBattle(env, body.battle);
    const current = await one<{ pvp_rating: number }>(env.DB, 'SELECT pvp_rating FROM users WHERE id = ?', userId);
    return { status: 'matched', rating: current?.pvp_rating ?? row.rating, roomCode: row.room_code, battle: body.battle };
  }
  return { status: 'matched', rating: row.rating, roomCode: row.room_code, battle: body.battle };
}

export async function joinRankedQueue(env: Env, userId: string, displayNameAr: string, deckId: string): Promise<RankedQueueView> {
  const existing = await queueRow(env, userId);
  if (existing?.status === 'matched') {
    const matched = await matchedResult(env, userId, existing);
    if (matched.battle?.status !== 'finished') return matched;
    await run(env.DB, 'DELETE FROM ranked_queue WHERE user_id = ? AND status = ?', userId, 'matched');
  }
  const activeBattle = await one<{ id: string }>(env.DB, `SELECT b.id FROM battles b JOIN battle_players bp ON bp.battle_id = b.id
    WHERE bp.user_id = ? AND b.status = 'active' AND b.game_mode IN ('ranked', 'tournament')
    UNION ALL
    SELECT t.id FROM tournaments t JOIN tournament_participants tp ON tp.tournament_id = t.id
    WHERE tp.user_id = ? AND tp.status = 'joined' AND t.status = 'active' LIMIT 1`, userId, userId);
  if (activeBattle) throw new AppError(409, 'ACTIVE_BATTLE_EXISTS', 'لديك معركة تنافسية نشطة. أكملها قبل دخول Ranked.');
  const [deck, user] = await Promise.all([
    loadDeck(env, userId, deckId),
    one<{ pvp_rating: number }>(env.DB, 'SELECT pvp_rating FROM users WHERE id = ?', userId),
  ]);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'اللاعب غير موجود.');
  await env.DB.prepare("DELETE FROM ranked_queue WHERE status = 'waiting' AND joined_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes')").run();
  await env.DB.prepare(`
    INSERT INTO ranked_queue (user_id, deck_id, rating, status, joined_at, updated_at)
    VALUES (?, ?, ?, 'waiting', ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET deck_id = excluded.deck_id, rating = excluded.rating,
      status = 'waiting', room_code = NULL, battle_id = NULL, joined_at = excluded.joined_at, updated_at = excluded.updated_at
  `).bind(userId, deckId, user.pvp_rating, nowIso(), nowIso()).run();
  const opponent = await one<QueueRow>(env.DB, `
    SELECT rq.* FROM ranked_queue rq
    JOIN users u ON u.id = rq.user_id
    WHERE rq.user_id <> ? AND rq.status = 'waiting' AND u.status = 'active'
      AND NOT EXISTS (SELECT 1 FROM battle_players bp JOIN battles b ON b.id = bp.battle_id
        WHERE bp.user_id = rq.user_id AND b.status = 'active' AND b.game_mode IN ('ranked', 'tournament'))
    ORDER BY ABS(rq.rating - ?), rq.joined_at LIMIT 1
  `, userId, user.pvp_rating);
  if (!opponent) return { status: 'waiting', rating: user.pvp_rating };

  const claimed = await env.DB.batch([
    statement(env.DB, `UPDATE ranked_queue SET status = 'matched', updated_at = ? WHERE user_id = ? AND status = 'waiting'
      AND NOT EXISTS (SELECT 1 FROM battle_players bp JOIN battles b ON b.id = bp.battle_id
        WHERE bp.user_id = ranked_queue.user_id AND b.status = 'active' AND b.game_mode IN ('ranked', 'tournament'))`, nowIso(), userId),
    statement(env.DB, `UPDATE ranked_queue SET status = 'matched', updated_at = ? WHERE user_id = ? AND status = 'waiting'
      AND NOT EXISTS (SELECT 1 FROM battle_players bp JOIN battles b ON b.id = bp.battle_id
        WHERE bp.user_id = ranked_queue.user_id AND b.status = 'active' AND b.game_mode IN ('ranked', 'tournament'))`, nowIso(), opponent.user_id),
  ]);
  if (!claimed[0] || !claimed[1] || claimed[0].meta.changes !== 1 || claimed[1].meta.changes !== 1) {
    const current = await queueRow(env, userId);
    return current?.status === 'matched' ? matchedResult(env, userId, current) : { status: 'waiting', rating: user.pvp_rating };
  }

  try {
    const [opponentDeck, opponentUser] = await Promise.all([
      loadDeck(env, opponent.user_id, opponent.deck_id),
      one<{ display_name_ar: string }>(env.DB, 'SELECT display_name_ar FROM users WHERE id = ?', opponent.user_id),
    ]);
    if (!opponentUser) throw new AppError(404, 'USER_NOT_FOUND', 'الخصم غير موجود.');
    const room = await createBattleRoom(env, {
      mode: 'ranked',
      affectsRating: true,
      host: { id: userId, nameAr: displayNameAr, participant: await participantFromDeck(deck, userId, displayNameAr) },
      guest: { id: opponent.user_id, nameAr: opponentUser.display_name_ar, participant: await participantFromDeck(opponentDeck, opponent.user_id, opponentUser.display_name_ar) },
    });
    await env.DB.batch([
      statement(env.DB, "UPDATE ranked_queue SET room_code = ?, battle_id = ?, updated_at = ? WHERE user_id = ?", room.code, room.battle?.id ?? null, nowIso(), userId),
      statement(env.DB, "UPDATE ranked_queue SET room_code = ?, battle_id = ?, updated_at = ? WHERE user_id = ?", room.code, room.battle?.id ?? null, nowIso(), opponent.user_id),
    ]);
    return { status: 'matched', rating: user.pvp_rating, roomCode: room.code, battle: room.battle };
  } catch (error) {
    await env.DB.batch([
      statement(env.DB, "UPDATE ranked_queue SET status = 'waiting', room_code = NULL, battle_id = NULL, updated_at = ? WHERE user_id = ?", nowIso(), userId),
      statement(env.DB, "UPDATE ranked_queue SET status = 'waiting', room_code = NULL, battle_id = NULL, updated_at = ? WHERE user_id = ?", nowIso(), opponent.user_id),
    ]);
    throw error;
  }
}

export async function getRankedStatus(env: Env, userId: string): Promise<RankedQueueView> {
  const row = await queueRow(env, userId);
  if (!row) {
    const user = await one<{ pvp_rating: number }>(env.DB, 'SELECT pvp_rating FROM users WHERE id = ?', userId);
    return { status: 'not_queued', rating: user?.pvp_rating ?? 0 };
  }
  if (row.status === 'matched') {
    const matched = await matchedResult(env, userId, row);
    if (matched.battle?.status !== 'finished') return matched;
    await run(env.DB, "DELETE FROM ranked_queue WHERE user_id = ? AND status = 'matched'", userId);
    return { status: 'not_queued', rating: matched.rating };
  }
  return { status: 'waiting', rating: row.rating };
}

export async function cancelRankedQueue(env: Env, userId: string): Promise<void> {
  await run(env.DB, "DELETE FROM ranked_queue WHERE user_id = ? AND status = 'waiting'", userId);
}
