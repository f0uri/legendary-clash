import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types.js';
import { requireUser } from '../auth.js';
import { AppError } from '../errors.js';
import { createCampaignBattle, createTrainingBattle } from '../battle-service.js';
import { getCampaignStageForUser, listCampaignStages } from '../campaign-service.js';
import { cancelRankedQueue, getRankedStatus, joinRankedQueue } from '../ranked-service.js';
import { getTournament, joinTournament, listTournaments, syncTournament } from '../tournament-service.js';
import { claimEventReward, listEventRewards } from '../event-service.js';
import { one } from '../db.js';

export const modeRoutes = new Hono<AppEnv>();

modeRoutes.get('/campaign/stages', async (c) => {
  const user = await requireUser(c);
  return c.json({ stages: await listCampaignStages(c.env, user.id) });
});

modeRoutes.post('/campaign/stages/:id/start', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ deckId: z.string().min(1) }).parse(await c.req.json());
  const stage = await getCampaignStageForUser(c.env, user.id, c.req.param('id'));
  const battle = await createCampaignBattle(c.env, user.id, user.displayNameAr, input.deckId, stage);
  return c.json({ battle }, 201);
});

modeRoutes.post('/battles/training', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ deckId: z.string().min(1), difficulty: z.enum(['easy', 'normal', 'hard']).default('normal') }).parse(await c.req.json());
  const battle = await createTrainingBattle(c.env, user.id, user.displayNameAr, input.deckId, input.difficulty);
  return c.json({ battle }, 201);
});

modeRoutes.post('/battles/ranked/queue', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ deckId: z.string().min(1) }).parse(await c.req.json());
  return c.json(await joinRankedQueue(c.env, user.id, user.displayNameAr, input.deckId), 202);
});

modeRoutes.get('/battles/ranked/queue', async (c) => {
  const user = await requireUser(c);
  return c.json(await getRankedStatus(c.env, user.id));
});

modeRoutes.delete('/battles/ranked/queue', async (c) => {
  const user = await requireUser(c);
  await cancelRankedQueue(c.env, user.id);
  return c.json({ ok: true });
});

modeRoutes.get('/tournaments', async (c) => {
  const user = await requireUser(c);
  return c.json({ tournaments: await listTournaments(c.env, user.id) });
});

modeRoutes.get('/tournaments/:id', async (c) => {
  const user = await requireUser(c);
  return c.json({ tournament: await getTournament(c.env, c.req.param('id'), user.id) });
});

modeRoutes.post('/tournaments/:id/join', async (c) => {
  const user = await requireUser(c);
  const input = z.object({ deckId: z.string().min(1) }).parse(await c.req.json());
  return c.json({ tournament: await joinTournament(c.env, user.id, c.req.param('id'), input.deckId) }, 201);
});

modeRoutes.post('/tournaments/:id/sync', async (c) => {
  const user = await requireUser(c);
  const tournamentId = c.req.param('id');
  const participant = await one<{ user_id: string }>(c.env.DB, 'SELECT user_id FROM tournament_participants WHERE tournament_id = ? AND user_id = ?', tournamentId, user.id);
  if (!participant && user.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'لست مشاركًا في هذه البطولة.');
  await syncTournament(c.env, tournamentId);
  return c.json({ tournament: await getTournament(c.env, tournamentId, user.id) });
});

modeRoutes.get('/events/rewards', async (c) => {
  const user = await requireUser(c);
  return c.json({ rewards: await listEventRewards(c.env, user.id) });
});

modeRoutes.post('/events/rewards/:id/claim', async (c) => {
  const user = await requireUser(c);
  await claimEventReward(c.env, user.id, c.req.param('id'));
  return c.json({ ok: true });
});
