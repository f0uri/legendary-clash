import type { BattleState, CampaignStageView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { all, nowIso, one, statement } from './db.js';
import { checkAchievements, grantReward } from './players.js';

interface StageRow {
  id: string;
  stage_key: string;
  name_ar: string;
  description_ar: string;
  ordinal: number;
  difficulty: 'easy' | 'normal' | 'hard';
  enemy_level: number;
  reward_coins: number;
  reward_gems: number;
  reward_xp: number;
}

interface ProgressRow { stage_id: string; stars: number; best_turns: number | null; completed_at: string | null }

export async function listCampaignStages(env: Env, userId: string): Promise<CampaignStageView[]> {
  const [stages, progress] = await Promise.all([
    all<StageRow>(env.DB, 'SELECT * FROM campaign_stages WHERE is_active = 1 ORDER BY ordinal'),
    all<ProgressRow>(env.DB, 'SELECT stage_id, stars, best_turns, completed_at FROM campaign_progress WHERE user_id = ?', userId),
  ]);
  const byStage = new Map(progress.map((entry) => [entry.stage_id, entry]));
  let previousCompleted = true;
  return stages.map((stage) => {
    const entry = byStage.get(stage.id);
    const completed = Boolean(entry?.completed_at);
    const unlocked = previousCompleted;
    previousCompleted = previousCompleted && completed;
    return {
      id: stage.id,
      key: stage.stage_key,
      nameAr: stage.name_ar,
      descriptionAr: stage.description_ar,
      ordinal: stage.ordinal,
      difficulty: stage.difficulty,
      enemyLevel: stage.enemy_level,
      rewardCoins: stage.reward_coins,
      rewardGems: stage.reward_gems,
      rewardXp: stage.reward_xp,
      unlocked,
      completed,
      stars: entry?.stars ?? 0,
      bestTurns: entry?.best_turns ?? null,
    };
  });
}

export async function getCampaignStageForUser(env: Env, userId: string, stageId: string): Promise<CampaignStageView> {
  const stage = (await listCampaignStages(env, userId)).find((entry) => entry.id === stageId);
  if (!stage) throw new AppError(404, 'CAMPAIGN_STAGE_NOT_FOUND', 'مرحلة الحملة غير موجودة.');
  if (!stage.unlocked) throw new AppError(409, 'CAMPAIGN_STAGE_LOCKED', 'أكمل المرحلة السابقة أولًا.');
  return stage;
}

export async function settleCampaignBattle(env: Env, state: BattleState, userId: string): Promise<void> {
  if (state.status !== 'finished' || state.mode !== 'campaign') return;
  const stageId = state.context?.campaignStageId;
  if (!stageId) return;
  const stage = await one<StageRow>(env.DB, 'SELECT * FROM campaign_stages WHERE id = ? AND is_active = 1', stageId);
  if (!stage) return;
  const won = state.winnerId === userId;
  if (!won) return;
  const surviving = state.players.find((player) => player.id === userId)?.team.filter((unit) => unit.hp > 0).length ?? 0;
  const stars = state.turn <= 5 && surviving === 3 ? 3 : state.turn <= 9 ? 2 : 1;
  const applied = await grantReward(env, userId, 'campaign_stage', stage.id, {
    coins: stage.reward_coins, gems: stage.reward_gems, xp: stage.reward_xp,
  }, { stars, turns: state.turn, mode: 'campaign' });
  if (applied) {
    await env.DB.prepare('UPDATE users SET wins = wins + 1, updated_at = ? WHERE id = ?').bind(nowIso(), userId).run();
  }
  await env.DB.batch([
    statement(env.DB, `
      INSERT INTO campaign_progress (user_id, stage_id, stars, best_turns, completed_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, stage_id) DO UPDATE SET
        stars = MAX(campaign_progress.stars, excluded.stars),
        best_turns = CASE WHEN campaign_progress.best_turns IS NULL OR excluded.best_turns < campaign_progress.best_turns THEN excluded.best_turns ELSE campaign_progress.best_turns END,
        completed_at = COALESCE(campaign_progress.completed_at, excluded.completed_at),
        updated_at = excluded.updated_at
    `, userId, stage.id, stars, state.turn, nowIso(), nowIso()),
  ]);
  await checkAchievements(env, userId);
}
