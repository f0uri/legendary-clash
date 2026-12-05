import type { BattleState } from '@legendary/contracts';
import type { Env } from './types.js';
import { getGameSettings } from './catalog.js';
import { updateEventProgress } from './event-service.js';
import { checkAchievements, grantReward } from './players.js';
import { nowIso } from './db.js';

/** Idempotent ranked settlement shared by the action route and room-status recovery. */
export async function settleRankedBattle(env: Env, battle: BattleState): Promise<void> {
  if (battle.mode !== 'ranked' || battle.status !== 'finished' || !battle.winnerId) return;
  const players = await env.DB.prepare('SELECT user_id AS userId FROM battle_players WHERE battle_id = ? AND is_ai = 0')
    .bind(battle.id).all<{ userId: string }>();
  const settings = await getGameSettings(env);
  for (const player of players.results) {
    const won = battle.winnerId === player.userId;
    const reward = won
      ? { coins: settings.rankedWinCoins, gems: settings.rankedWinGems, xp: settings.rankedWinXp }
      : { coins: settings.rankedLossCoins, gems: 0, xp: settings.rankedLossXp };
    const applied = await grantReward(env, player.userId, 'ranked_battle', battle.id, reward, { won, mode: 'ranked' });
    if (applied) {
      await env.DB.prepare('UPDATE users SET wins = wins + ?, losses = losses + ?, updated_at = ? WHERE id = ?')
        .bind(won ? 1 : 0, won ? 0 : 1, nowIso(), player.userId).run();
      const delta = won ? settings.ratingWinDelta : settings.ratingLossDelta;
      await env.DB.prepare('UPDATE rankings SET rating = MAX(0, rating + ?), wins = wins + ?, losses = losses + ?, updated_at = ? WHERE user_id = ?')
        .bind(delta, won ? 1 : 0, won ? 0 : 1, nowIso(), player.userId).run();
      await env.DB.prepare('UPDATE users SET pvp_rating = (SELECT rating FROM rankings WHERE user_id = ?) WHERE id = ?')
        .bind(player.userId, player.userId).run();
      await updateEventProgress(env, player.userId, 'ranked_battles', 1);
      if (won) await updateEventProgress(env, player.userId, 'ranked_wins', 1);
    }
    await checkAchievements(env, player.userId);
  }
}
