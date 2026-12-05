import type { EventRewardView } from '@legendary/contracts';
import type { Env } from './types.js';
import { AppError } from './errors.js';
import { all, nowIso, one, run } from './db.js';
import { checkAchievements, grantReward } from './players.js';
import { syncTournament } from './tournament-service.js';

interface EventRewardRow {
  id: string;
  event_id: string;
  event_name_ar: string;
  name_ar: string;
  metric: EventRewardView['metric'];
  goal: number;
  reward_coins: number;
  reward_gems: number;
  reward_xp: number;
  progress: number;
  claimed: number;
}

export async function listEventRewards(env: Env, userId: string): Promise<EventRewardView[]> {
  const rows = await all<EventRewardRow>(env.DB, `
    SELECT er.id, er.event_id, e.name_ar AS event_name_ar, er.name_ar, er.metric, er.goal,
      er.reward_coins, er.reward_gems, er.reward_xp, COALESCE(per.progress, 0) AS progress,
      COALESCE(per.claimed, 0) AS claimed
    FROM event_rewards er
    JOIN events e ON e.id = er.event_id
    LEFT JOIN player_event_rewards per ON per.event_reward_id = er.id AND per.user_id = ?
    WHERE er.is_active = 1 AND e.is_active = 1
      AND e.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND e.ends_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now')
    ORDER BY e.starts_at, er.goal
  `, userId);
  return rows.map((row) => ({
    id: row.id,
    eventId: row.event_id,
    eventNameAr: row.event_name_ar,
    nameAr: row.name_ar,
    metric: row.metric,
    goal: row.goal,
    progress: row.progress,
    rewardCoins: row.reward_coins,
    rewardGems: row.reward_gems,
    rewardXp: row.reward_xp,
    completed: row.progress >= row.goal,
    claimed: row.claimed === 1,
  }));
}

export async function updateEventProgress(env: Env, userId: string, metric: EventRewardView['metric'], amount = 1): Promise<void> {
  await env.DB.prepare(`
    INSERT INTO player_event_rewards (user_id, event_reward_id, progress, claimed, updated_at)
    SELECT ?, er.id, ?, 0, ?
    FROM event_rewards er JOIN events e ON e.id = er.event_id
    WHERE er.metric = ? AND er.is_active = 1 AND e.is_active = 1
      AND e.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND e.ends_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now')
    ON CONFLICT(user_id, event_reward_id) DO UPDATE SET
      progress = MIN((SELECT goal FROM event_rewards WHERE id = player_event_rewards.event_reward_id), player_event_rewards.progress + excluded.progress),
      updated_at = excluded.updated_at
  `).bind(userId, amount, nowIso(), metric).run();
  if (metric === 'tournament_battles' || metric === 'tournament_wins') {
    const rows = await all<{ tournament_id: string }>(env.DB, `SELECT DISTINCT tournament_id FROM tournament_matches
      WHERE player1_id = ? OR player2_id = ?`, userId, userId);
    for (const row of rows) await syncTournament(env, row.tournament_id);
  }
}

export async function claimEventReward(env: Env, userId: string, rewardId: string): Promise<void> {
  const reward = await one<{
    id: string; goal: number; reward_coins: number; reward_gems: number; reward_xp: number; progress: number; claimed: number;
  }>(env.DB, `
    SELECT er.id, er.goal, er.reward_coins, er.reward_gems, er.reward_xp,
      COALESCE(per.progress, 0) AS progress, COALESCE(per.claimed, 0) AS claimed
    FROM event_rewards er JOIN events e ON e.id = er.event_id
    LEFT JOIN player_event_rewards per ON per.event_reward_id = er.id AND per.user_id = ?
    WHERE er.id = ? AND er.is_active = 1 AND e.is_active = 1
      AND e.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND e.ends_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now')
  `, userId, rewardId);
  if (!reward) throw new AppError(404, 'EVENT_REWARD_NOT_FOUND', 'مكافأة الحدث غير متاحة.');
  if (reward.claimed) throw new AppError(409, 'EVENT_REWARD_CLAIMED', 'تم استلام مكافأة الحدث بالفعل.');
  if (reward.progress < reward.goal) throw new AppError(409, 'EVENT_REWARD_INCOMPLETE', 'لم تكتمل متطلبات مكافأة الحدث.');
  await grantReward(env, userId, 'event_reward', reward.id, {
    coins: reward.reward_coins, gems: reward.reward_gems, xp: reward.reward_xp,
  });
  await run(env.DB, 'UPDATE player_event_rewards SET claimed = 1, updated_at = ? WHERE user_id = ? AND event_reward_id = ?', nowIso(), userId, reward.id);
  await checkAchievements(env, userId);
}
