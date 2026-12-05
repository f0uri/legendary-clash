import { Hono } from 'hono';
import { z } from 'zod';
import type { BattleAction } from '@legendary/contracts';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { applyPveAction, createPveBattle, getBattleForUser, listBattles } from '../battle-service.js';

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('attack'), targetUid: z.string().optional() }),
  z.object({ type: z.literal('skill'), skillId: z.string(), targetUid: z.string().optional() }),
  z.object({ type: z.literal('defend') }),
  z.object({ type: z.literal('play_card'), cardId: z.string(), targetUid: z.string().optional() }),
  z.object({ type: z.literal('switch'), targetUid: z.string() }),
  z.object({ type: z.literal('end_turn') }),
]);

export const battleRoutes = new Hono<AppEnv>();

battleRoutes.post('/battles/pve', async (c) => {
  const user = await requireUser(c);
  const schema = z.object({ deckId: z.string().min(1), difficulty: z.enum(['easy', 'normal', 'hard']).default('normal') });
  const input = schema.parse(await c.req.json());
  const state = await createPveBattle(c.env, user.id, user.displayNameAr, input.deckId, input.difficulty);
  return c.json({ battle: state }, 201);
});

battleRoutes.get('/battles', async (c) => {
  const user = await requireUser(c);
  return c.json({ battles: await listBattles(c.env, user.id) });
});

battleRoutes.get('/battles/:id', async (c) => {
  const user = await requireUser(c);
  return c.json({ battle: await getBattleForUser(c.env, c.req.param('id'), user.id) });
});

battleRoutes.post('/battles/:id/actions', async (c) => {
  const user = await requireUser(c);
  const schema = z.object({ action: actionSchema });
  const { action } = schema.parse(await c.req.json());
  const state = await applyPveAction(c.env, c.req.param('id'), user.id, action as BattleAction);
  return c.json({ battle: state });
});
