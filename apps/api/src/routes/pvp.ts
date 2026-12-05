import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { BattleAction } from '@legendary/contracts';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { loadDeck, participantFromDeck } from '../battle-service.js';
import { AppError } from '../errors.js';

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('attack'), targetUid: z.string().optional() }),
  z.object({ type: z.literal('skill'), skillId: z.string(), targetUid: z.string().optional() }),
  z.object({ type: z.literal('defend') }),
  z.object({ type: z.literal('play_card'), cardId: z.string(), targetUid: z.string().optional() }),
  z.object({ type: z.literal('switch'), targetUid: z.string() }),
  z.object({ type: z.literal('end_turn') }),
]);

function roomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
}

function validateCode(code: string): string {
  if (!/^[A-Z2-9]{6}$/.test(code)) throw new AppError(400, 'INVALID_ROOM_CODE', 'رمز الغرفة يجب أن يتكون من ستة أحرف.');
  return code.toUpperCase();
}

async function roomStub(c: Context<AppEnv>, code: string) {
  return c.env.BATTLE_ROOMS.get(c.env.BATTLE_ROOMS.idFromName(code));
}

export const pvpRoutes = new Hono<AppEnv>();

pvpRoutes.post('/battles/pvp', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ deckId: z.string().min(1) }).parse(await c.req.json());
  const deck = await loadDeck(c.env, user.id, input.deckId);
  const participant = await participantFromDeck(deck, user.id, user.displayNameAr);
  const code = roomCode();
  const response = await (await roomStub(c, code)).fetch('https://battle-room/create', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, userId: user.id, nameAr: user.displayNameAr, participant }),
  });
  if (!response.ok) throw new AppError(502, 'ROOM_CREATE_FAILED', 'تعذر إنشاء غرفة القتال.');
  return c.json(await response.json(), 201);
});

pvpRoutes.post('/battles/pvp/join', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ code: z.string(), deckId: z.string().min(1) }).parse(await c.req.json());
  const code = validateCode(input.code);
  const deck = await loadDeck(c.env, user.id, input.deckId);
  const participant = await participantFromDeck(deck, user.id, user.displayNameAr);
  const response = await (await roomStub(c, code)).fetch('https://battle-room/join', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, nameAr: user.displayNameAr, participant }),
  });
  const body = await response.json();
  if (!response.ok) return c.json(body, response.status as 400);
  return c.json(body, 201);
});

pvpRoutes.get('/battles/pvp/room/:code', async (c) => {
  const user = await requireUser(c);
  const code = validateCode(c.req.param('code'));
  const response = await (await roomStub(c, code)).fetch('https://battle-room/state', { headers: { 'x-user-id': user.id } });
  const body = await response.json();
  return c.json(body, response.status as 200);
});

pvpRoutes.post('/battles/pvp/room/:code/actions', async (c) => {
  const user = await requireUser(c);
  const code = validateCode(c.req.param('code'));
  const { action } = z.object({ action: actionSchema }).parse(await c.req.json());
  const response = await (await roomStub(c, code)).fetch('https://battle-room/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': user.id },
    body: JSON.stringify({ userId: user.id, action: action as BattleAction }),
  });
  const body = await response.json();
  return c.json(body, response.status as 200);
});
