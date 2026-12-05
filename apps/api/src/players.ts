import type { ProgressView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { all, nowIso, one, randomId, run, statement, utcDate } from './db.js';
import { getGameSettings } from './catalog.js';

export interface Reward {
  coins: number;
  gems: number;
  xp: number;
}

export function levelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 100) + 1);
}

export async function grantReward(
  env: Env,
  userId: string,
  sourceType: string,
  sourceId: string,
  reward: Reward,
  payload: Record<string, unknown> = {},
): Promise<boolean> {
  const id = randomId('reward-');
  const results = await env.DB.batch([
    statement(env.DB, `
      INSERT OR IGNORE INTO reward_grants (id, user_id, source_type, source_id, coins, gems, xp, payload_json, applied)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `, id, userId, sourceType, sourceId, reward.coins, reward.gems, reward.xp, JSON.stringify(payload)),
    statement(env.DB, `
      UPDATE users SET coins = coins + ?, gems = gems + ?, xp = xp + ?,
        level = MAX(1, ((xp + ?) / 100) + 1), updated_at = ?
      WHERE id = ? AND EXISTS (
        SELECT 1 FROM reward_grants WHERE user_id = ? AND source_type = ? AND source_id = ? AND applied = 0
      )
    `, reward.coins, reward.gems, reward.xp, reward.xp, nowIso(), userId, userId, sourceType, sourceId),
    statement(env.DB, `
      UPDATE reward_grants SET applied = 1
      WHERE user_id = ? AND source_type = ? AND source_id = ? AND applied = 0
    `, userId, sourceType, sourceId),
  ]);
  const update = results[1];
  return Boolean(update?.meta.changes);
}

export async function updateMissionProgress(env: Env, userId: string, metric: string, amount = 1): Promise<void> {
  await env.DB.prepare(`
    INSERT INTO player_missions (user_id, mission_id, progress, completed, claimed, period_key)
    SELECT ?, id, ?, 0, 0, period_key FROM missions
    WHERE metric = ? AND is_active = 1 AND period_key = 'permanent'
    ON CONFLICT(user_id, mission_id, period_key) DO UPDATE SET
      progress = MIN((SELECT goal FROM missions WHERE id = player_missions.mission_id), player_missions.progress + excluded.progress),
      completed = CASE WHEN MIN((SELECT goal FROM missions WHERE id = player_missions.mission_id), player_missions.progress + excluded.progress) >= (SELECT goal FROM missions WHERE id = player_missions.mission_id) THEN 1 ELSE 0 END,
      updated_at = ?
  `).bind(userId, amount, metric, nowIso()).run();
}

export async function checkAchievements(env: Env, userId: string): Promise<void> {
  const metrics = await env.DB.prepare(`
    SELECT
      (SELECT COUNT(*) FROM battle_players bp JOIN battles b ON b.id = bp.battle_id WHERE bp.user_id = ? AND b.status = 'finished') AS battles_played,
      (SELECT COUNT(*) FROM user_cards WHERE user_id = ?) AS unique_cards,
      (SELECT level FROM users WHERE id = ?) AS level
  `).bind(userId, userId, userId).first<{ battles_played: number; unique_cards: number; level: number }>();
  if (!metrics) return;
  const achievements = await all<{
    id: string; metric: string; goal: number; reward_coins: number; reward_gems: number; reward_xp: number;
  }>(env.DB, 'SELECT id, metric, goal, reward_coins, reward_gems, reward_xp FROM achievements');
  for (const achievement of achievements) {
    const value = metrics[achievement.metric as keyof typeof metrics] ?? 0;
    if (value < achievement.goal) continue;
    const inserted = await env.DB.prepare('INSERT OR IGNORE INTO player_achievements (user_id, achievement_id) VALUES (?, ?)')
      .bind(userId, achievement.id).run();
    if (inserted.meta.changes > 0) {
      await grantReward(env, userId, 'achievement', achievement.id, {
        coins: achievement.reward_coins,
        gems: achievement.reward_gems,
        xp: achievement.reward_xp,
      });
    }
  }
}

export async function createPlayerWithStarter(
  env: Env,
  input: { id: string; email: string; passwordHash: string; passwordSalt: string; displayNameAr: string; starterCoins: number; starterGems: number },
): Promise<void> {
  const deckId = randomId('deck-');
  const starter = [
    ['card-ember-whelp', 1], ['card-tide-guardian', 1], ['card-grove-sentinel', 1],
    ['card-flame-burst', 0], ['card-mend', 0], ['card-stone-guard', 0],
  ] as const;
  const results = await env.DB.batch([
    statement(env.DB, `
      INSERT INTO users (id, email, password_hash, password_salt, display_name_ar, coins, gems)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, input.id, input.email, input.passwordHash, input.passwordSalt, input.displayNameAr, input.starterCoins, input.starterGems),
    ...starter.map(([cardId, isMonster], slot) => statement(env.DB, `
      INSERT INTO user_cards (user_id, card_id, quantity) VALUES (?, ?, 1)
    `, input.id, cardId)),
    statement(env.DB, 'INSERT INTO decks (id, user_id, name_ar, is_active) VALUES (?, ?, ?, 1)', deckId, input.id, 'فريق البداية'),
    ...starter.map(([cardId, isMonster], slot) => statement(env.DB, `
      INSERT INTO deck_cards (deck_id, card_id, slot, is_monster) VALUES (?, ?, ?, ?)
    `, deckId, cardId, slot, isMonster)),
    statement(env.DB, 'INSERT INTO rankings (user_id) VALUES (?)', input.id),
    statement(env.DB, `
      INSERT INTO player_missions (user_id, mission_id, progress, completed, claimed, period_key)
      SELECT ?, id, 0, 0, 0, period_key FROM missions WHERE is_active = 1 AND period_key = 'permanent'
    `, input.id),
  ]);
  if (results[0]?.meta.changes !== 1) throw new AppError(409, 'EMAIL_EXISTS', 'هذا البريد الإلكتروني مسجل بالفعل.');
}

export async function getProgress(env: Env, userId: string): Promise<ProgressView> {
  const user = await one<{ level: number; xp: number; coins: number; gems: number }>(env.DB, `
    SELECT level, xp, coins, gems FROM users WHERE id = ?
  `, userId);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'اللاعب غير موجود.');
  const latestDaily = await one<{ claim_date: string; streak: number }>(env.DB, `
    SELECT claim_date, streak FROM daily_claims WHERE user_id = ? ORDER BY claim_date DESC LIMIT 1
  `, userId);
  const missions = await all<{
    id: string; name_ar: string; description_ar: string; progress: number; goal: number;
    reward_coins: number; reward_gems: number; reward_xp: number; completed: number; claimed: number;
  }>(env.DB, `
    SELECT m.id, m.name_ar, m.description_ar, COALESCE(pm.progress, 0) AS progress, m.goal,
      m.reward_coins, m.reward_gems, m.reward_xp,
      COALESCE(pm.completed, 0) AS completed, COALESCE(pm.claimed, 0) AS claimed
    FROM missions m LEFT JOIN player_missions pm ON pm.mission_id = m.id AND pm.user_id = ? AND pm.period_key = m.period_key
    WHERE m.is_active = 1 AND m.period_key = 'permanent' ORDER BY m.id
  `, userId);
  const achievements = await all<{
    id: string; achievement_key: string; name_ar: string; description_ar: string; unlocked_at: string | null;
  }>(env.DB, `
    SELECT a.id, a.achievement_key, a.name_ar, a.description_ar, pa.unlocked_at
    FROM achievements a LEFT JOIN player_achievements pa ON pa.achievement_id = a.id AND pa.user_id = ?
    ORDER BY a.id
  `, userId);
  const xpIntoLevel = user.xp % 100;
  return {
    level: user.level,
    xp: user.xp,
    xpIntoLevel,
    xpForNextLevel: 100,
    coins: user.coins,
    gems: user.gems,
    dailyAvailable: latestDaily?.claim_date !== utcDate(),
    streak: latestDaily?.claim_date === utcDate() ? latestDaily.streak : 0,
    missions: missions.map((mission) => ({
      id: mission.id,
      nameAr: mission.name_ar,
      descriptionAr: mission.description_ar,
      progress: mission.progress,
      goal: mission.goal,
      rewardCoins: mission.reward_coins,
      rewardGems: mission.reward_gems,
      rewardXp: mission.reward_xp,
      completed: mission.completed === 1,
      claimed: mission.claimed === 1,
    })),
    achievements: achievements.map((achievement) => ({
      id: achievement.id,
      key: achievement.achievement_key,
      nameAr: achievement.name_ar,
      descriptionAr: achievement.description_ar,
      unlocked: Boolean(achievement.unlocked_at),
    })),
  };
}

export async function claimDaily(env: Env, userId: string): Promise<{ reward: Reward; streak: number }> {
  const today = utcDate();
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const existing = await one(env.DB, 'SELECT claim_date FROM daily_claims WHERE user_id = ? AND claim_date = ?', userId, today);
  if (existing) throw new AppError(409, 'DAILY_ALREADY_CLAIMED', 'تم استلام المكافأة اليومية اليوم.');
  const previous = await one<{ streak: number; claim_date: string }>(env.DB, `
    SELECT streak, claim_date FROM daily_claims WHERE user_id = ? ORDER BY claim_date DESC LIMIT 1
  `, userId);
  const streak = previous?.claim_date === yesterday ? previous.streak + 1 : 1;
  const settings = await getGameSettings(env);
  const reward = { coins: settings.dailyBaseCoins + (streak - 1) * 20, gems: settings.dailyBaseGems, xp: settings.dailyBaseXp };
  const inserted = await env.DB.prepare(`
    INSERT OR IGNORE INTO daily_claims (user_id, claim_date, streak, coins, gems, xp) VALUES (?, ?, ?, ?, ?, ?)
  `).bind(userId, today, streak, reward.coins, reward.gems, reward.xp).run();
  if (inserted.meta.changes === 0) throw new AppError(409, 'DAILY_ALREADY_CLAIMED', 'تم استلام المكافأة اليومية اليوم.');
  await grantReward(env, userId, 'daily', today, reward, { streak });
  await checkAchievements(env, userId);
  return { reward, streak };
}

export async function claimMission(env: Env, userId: string, missionId: string): Promise<Reward> {
  const mission = await one<{
    id: string; goal: number; reward_coins: number; reward_gems: number; reward_xp: number; progress: number; completed: number; claimed: number;
  }>(env.DB, `
    SELECT m.id, m.goal, m.reward_coins, m.reward_gems, m.reward_xp,
      COALESCE(pm.progress, 0) AS progress, COALESCE(pm.completed, 0) AS completed, COALESCE(pm.claimed, 0) AS claimed
    FROM missions m LEFT JOIN player_missions pm ON pm.mission_id = m.id AND pm.user_id = ? AND pm.period_key = m.period_key
    WHERE m.id = ? AND m.is_active = 1
  `, userId, missionId);
  if (!mission) throw new AppError(404, 'MISSION_NOT_FOUND', 'المهمة غير موجودة.');
  if (mission.claimed) throw new AppError(409, 'MISSION_ALREADY_CLAIMED', 'تم استلام مكافأة هذه المهمة.');
  if (!mission.completed || mission.progress < mission.goal) throw new AppError(409, 'MISSION_INCOMPLETE', 'لم تكتمل المهمة بعد.');
  const reward = { coins: mission.reward_coins, gems: mission.reward_gems, xp: mission.reward_xp };
  await grantReward(env, userId, 'mission', missionId, reward);
  await run(env.DB, 'UPDATE player_missions SET claimed = 1, updated_at = ? WHERE user_id = ? AND mission_id = ?', nowIso(), userId, missionId);
  await checkAchievements(env, userId);
  return reward;
}
