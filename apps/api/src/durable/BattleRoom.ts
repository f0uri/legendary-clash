import { DurableObject } from 'cloudflare:workers';
import type { BattleAction, BattleState } from '@legendary/contracts';
import { createBattle, performAction, type BattleParticipantInput } from '@legendary/game-engine';
import type { Env } from '../types.js';
import { getAdvantages, getGameSettings } from '../catalog.js';
import { checkAchievements, grantReward } from '../players.js';
import { nowIso, randomId, statement } from '../db.js';

interface BattleRoomData {
  code: string;
  status: 'waiting' | 'active' | 'finished';
  hostId: string;
  hostNameAr: string;
  host: BattleParticipantInput;
  guestId?: string;
  guestNameAr?: string;
  guest?: BattleParticipantInput;
  battle?: BattleState;
  createdAt: string;
}

function failure(status: number, code: string, messageAr: string): Response {
  return Response.json({ error: { code, messageAr } }, { status });
}

export class BattleRoom extends DurableObject<Env> {
  private async room(): Promise<BattleRoomData | null> {
    return (await this.ctx.storage.get<BattleRoomData>('room')) ?? null;
  }

  private async save(room: BattleRoomData): Promise<void> {
    await this.ctx.storage.put('room', room);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/create') {
      const input = await request.json() as { code: string; userId: string; nameAr: string; participant: BattleParticipantInput };
      const existing = await this.room();
      if (existing) return failure(409, 'ROOM_EXISTS', 'غرفة القتال موجودة بالفعل.');
      const room: BattleRoomData = {
        code: input.code, status: 'waiting', hostId: input.userId, hostNameAr: input.nameAr,
        host: input.participant, createdAt: nowIso(),
      };
      await this.save(room);
      return Response.json({ code: room.code, status: room.status });
    }

    if (request.method === 'POST' && url.pathname === '/join') {
      const input = await request.json() as { userId: string; nameAr: string; participant: BattleParticipantInput };
      const room = await this.room();
      if (!room) return failure(404, 'ROOM_NOT_FOUND', 'غرفة القتال غير موجودة.');
      if (room.status !== 'waiting') return failure(409, 'ROOM_NOT_OPEN', 'الغرفة لم تعد متاحة للانضمام.');
      if (input.userId === room.hostId) return failure(400, 'ALREADY_IN_ROOM', 'أنت مضيف هذه الغرفة بالفعل.');
      const [settings, advantages] = await Promise.all([getGameSettings(this.env), getAdvantages(this.env)]);
      const id = randomId('battle-');
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? Date.now();
      const battle = createBattle({
        id, mode: 'pvp', seed, players: [room.host, input.participant], advantages,
        settings: {
          startingEnergy: settings.startingEnergy, maxEnergy: settings.maxEnergy,
          openingHandSize: settings.openingHandSize, maxHandSize: settings.maxHandSize, criticalChance: settings.criticalChance,
        },
      });
      room.guestId = input.userId;
      room.guestNameAr = input.nameAr;
      room.guest = input.participant;
      room.battle = battle;
      room.status = 'active';
      await this.env.DB.batch([
        statement(this.env.DB, `
          INSERT INTO battles (id, mode, seed, current_turn, active_player_id, state_json, version, room_code)
          VALUES (?, 'pvp', ?, ?, ?, ?, ?, ?)
        `, id, seed, battle.turn, battle.activePlayerId, JSON.stringify(battle), battle.version, room.code),
        statement(this.env.DB, 'INSERT INTO battle_players (battle_id, user_id, slot, is_ai, display_name_ar, team_json) VALUES (?, ?, 0, 0, ?, ?)',
          id, room.hostId, room.hostNameAr, JSON.stringify(battle.players[0].team)),
        statement(this.env.DB, 'INSERT INTO battle_players (battle_id, user_id, slot, is_ai, display_name_ar, team_json) VALUES (?, ?, 1, 0, ?, ?)',
          id, input.userId, input.nameAr, JSON.stringify(battle.players[1].team)),
      ]);
      await this.save(room);
      return Response.json({ code: room.code, status: room.status, battle });
    }

    if (request.method === 'GET' && url.pathname === '/state') {
      const userId = request.headers.get('x-user-id');
      const room = await this.room();
      if (!room) return failure(404, 'ROOM_NOT_FOUND', 'غرفة القتال غير موجودة.');
      if (userId !== room.hostId && userId !== room.guestId) return failure(403, 'NOT_A_PARTICIPANT', 'لست مشاركًا في هذه الغرفة.');
      return Response.json({
        code: room.code, status: room.status, hostNameAr: room.hostNameAr, guestNameAr: room.guestNameAr ?? null,
        battle: room.battle ?? null,
      });
    }

    if (request.method === 'POST' && url.pathname === '/action') {
      const input = await request.json() as { userId: string; action: BattleAction };
      const room = await this.room();
      if (!room?.battle) return failure(404, 'BATTLE_NOT_FOUND', 'المعركة غير موجودة.');
      if (room.status !== 'active') return failure(409, 'BATTLE_FINISHED', 'انتهت المعركة بالفعل.');
      if (input.userId !== room.hostId && input.userId !== room.guestId) return failure(403, 'NOT_A_PARTICIPANT', 'لست مشاركًا في هذه المعركة.');
      const previous = room.battle;
      let battle: BattleState;
      try {
        battle = performAction(previous, input.userId, input.action, await getAdvantages(this.env));
      } catch (error) {
        return failure(409, error instanceof Error && 'code' in error ? String(error.code) : 'BATTLE_ACTION_ERROR', error instanceof Error ? error.message : 'إجراء القتال غير صالح.');
      }
      room.battle = battle;
      const newEvents = battle.log.slice(previous.log.length);
      const results = await this.env.DB.batch([
        statement(this.env.DB, `
          UPDATE battles SET state_json = ?, version = ?, current_turn = ?, active_player_id = ?, winner_id = ?, status = ?, finished_at = ?, updated_at = ?
          WHERE id = ? AND version = ? AND status = 'active'
        `, JSON.stringify(battle), battle.version, battle.turn, battle.activePlayerId, battle.winnerId, battle.status,
          battle.status === 'finished' ? nowIso() : null, nowIso(), battle.id, previous.version),
        statement(this.env.DB, 'INSERT INTO battle_actions (battle_id, actor_user_id, turn_number, action_type, payload_json, result_json) VALUES (?, ?, ?, ?, ?, ?)',
          battle.id, input.userId, previous.turn, input.action.type, JSON.stringify(input.action), JSON.stringify({ version: battle.version, status: battle.status })),
        ...newEvents.map((event, index) => statement(this.env.DB, 'INSERT INTO battle_events (battle_id, sequence, event_type, message_ar, data_json) VALUES (?, ?, ?, ?, ?)',
          battle.id, previous.log.length + index + 1, event.kind, event.messageAr, JSON.stringify(event))),
      ]);
      if (!results[0] || results[0].meta.changes !== 1) {
        return failure(409, 'BATTLE_CONFLICT', 'تغيّرت حالة المعركة. حدّث الصفحة قبل إعادة الإجراء.');
      }
      if (battle.status === 'finished') {
        room.status = 'finished';
        await this.settle(battle, room);
      }
      await this.save(room);
      return Response.json({ battle, code: room.code, status: room.status });
    }

    return failure(404, 'NOT_FOUND', 'المسار غير موجود.');
  }

  private async settle(battle: BattleState, room: BattleRoomData): Promise<void> {
    if (!room.guestId || !battle.winnerId) return;
    const settings = await getGameSettings(this.env);
    const participants = [
      { id: room.hostId, won: battle.winnerId === room.hostId },
      { id: room.guestId, won: battle.winnerId === room.guestId },
    ];
    for (const participant of participants) {
      const reward = participant.won
        ? { coins: settings.pveWinCoins, gems: settings.pveWinGems, xp: settings.pveWinXp }
        : { coins: settings.pveLossCoins, gems: 0, xp: settings.pveLossXp };
      const applied = await grantReward(this.env, participant.id, 'pvp_battle', battle.id, reward, { won: participant.won });
      if (applied) {
        await this.env.DB.prepare('UPDATE users SET wins = wins + ?, losses = losses + ?, updated_at = ? WHERE id = ?')
          .bind(participant.won ? 1 : 0, participant.won ? 0 : 1, nowIso(), participant.id).run();
        const delta = participant.won ? 25 : -15;
        await this.env.DB.prepare('UPDATE rankings SET rating = MAX(0, rating + ?), wins = wins + ?, losses = losses + ?, updated_at = ? WHERE user_id = ?')
          .bind(delta, participant.won ? 1 : 0, participant.won ? 0 : 1, nowIso(), participant.id).run();
        await this.env.DB.prepare('UPDATE users SET pvp_rating = (SELECT rating FROM rankings WHERE user_id = ?) WHERE id = ?').bind(participant.id, participant.id).run();
      }
      await checkAchievements(this.env, participant.id);
    }
  }
}
