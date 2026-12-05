import type { BattleContext, BattleMode, BattleState } from '@legendary/contracts';
import type { BattleParticipantInput } from '@legendary/game-engine';
import type { Env } from './types.js';
import { AppError } from './errors.js';

export type RoomMode = Extract<BattleMode, 'pvp' | 'ranked' | 'tournament'>;

export interface RoomParticipant {
  id: string;
  nameAr: string;
  participant: BattleParticipantInput;
}

export interface CreateRoomInput {
  mode: RoomMode;
  host: RoomParticipant;
  guest?: RoomParticipant;
  context?: BattleContext;
  affectsRating?: boolean;
}

export interface RoomCreationResult {
  code: string;
  status: 'waiting' | 'active' | 'finished';
  battle?: BattleState;
}

export function roomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
}

export async function createBattleRoom(env: Env, input: CreateRoomInput): Promise<RoomCreationResult> {
  const code = roomCode();
  const stub = env.BATTLE_ROOMS.get(env.BATTLE_ROOMS.idFromName(code));
  const response = await stub.fetch('https://battle-room/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      mode: input.mode,
      context: input.context,
      affectsRating: input.affectsRating ?? false,
      userId: input.host.id,
      nameAr: input.host.nameAr,
      participant: input.host.participant,
      guest: input.guest ? {
        userId: input.guest.id,
        nameAr: input.guest.nameAr,
        participant: input.guest.participant,
      } : undefined,
    }),
  });
  const body = await response.json() as RoomCreationResult & { error?: { messageAr: string } };
  if (!response.ok) throw new AppError(502, 'ROOM_CREATE_FAILED', body.error?.messageAr ?? 'تعذر إنشاء غرفة القتال.');
  return body;
}
