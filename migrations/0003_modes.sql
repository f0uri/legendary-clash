ALTER TABLE battles ADD COLUMN game_mode TEXT NOT NULL DEFAULT 'pve';
ALTER TABLE battles ADD COLUMN campaign_stage_id TEXT;
ALTER TABLE battles ADD COLUMN tournament_match_id TEXT;
CREATE INDEX idx_battles_game_mode ON battles(game_mode, status);

CREATE TABLE ranked_queue (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'matched')),
  room_code TEXT,
  battle_id TEXT,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_ranked_queue_waiting ON ranked_queue(status, rating, joined_at);

CREATE TABLE campaign_stages (
  id TEXT PRIMARY KEY,
  stage_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  ordinal INTEGER NOT NULL UNIQUE,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'normal', 'hard')),
  enemy_level INTEGER NOT NULL CHECK (enemy_level >= 1),
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_gems INTEGER NOT NULL DEFAULT 0 CHECK (reward_gems >= 0),
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE TABLE campaign_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES campaign_stages(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
  best_turns INTEGER,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, stage_id)
);

CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size IN (4, 8)),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'active', 'finished')),
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_gems INTEGER NOT NULL DEFAULT 0 CHECK (reward_gems >= 0),
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  champion_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  starts_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_tournaments_status ON tournaments(status, created_at);

CREATE TABLE tournament_participants (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE RESTRICT,
  seed INTEGER NOT NULL CHECK (seed > 0),
  status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'eliminated', 'champion')),
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (tournament_id, user_id),
  UNIQUE (tournament_id, seed)
);

CREATE TABLE tournament_matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round INTEGER NOT NULL CHECK (round >= 0),
  slot INTEGER NOT NULL CHECK (slot >= 0),
  player1_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player2_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  winner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  battle_id TEXT REFERENCES battles(id) ON DELETE SET NULL,
  room_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'finished')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (tournament_id, round, slot),
  CHECK (player1_id <> player2_id)
);
CREATE INDEX idx_tournament_matches_status ON tournament_matches(tournament_id, status, round);

CREATE TABLE event_rewards (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('ranked_wins', 'ranked_battles', 'tournament_wins', 'tournament_battles')),
  goal INTEGER NOT NULL CHECK (goal > 0),
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_gems INTEGER NOT NULL DEFAULT 0 CHECK (reward_gems >= 0),
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_event_reward_unique ON event_rewards(event_id, metric, goal);

CREATE TABLE player_event_rewards (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_reward_id TEXT NOT NULL REFERENCES event_rewards(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  claimed INTEGER NOT NULL DEFAULT 0 CHECK (claimed IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, event_reward_id)
);

INSERT OR IGNORE INTO campaign_stages (id, stage_key, name_ar, description_ar, ordinal, difficulty, enemy_level, reward_coins, reward_gems, reward_xp, is_active) VALUES
('campaign-1', 'campaign-1', 'بوابة الرماد', 'اختبار أول ضد حراس اللهب.', 1, 'easy', 1, 120, 1, 45, 1),
('campaign-2', 'campaign-2', 'ضفاف المد', 'واجه حارس المد في معركة ساحلية.', 2, 'easy', 3, 150, 1, 55, 1),
('campaign-3', 'campaign-3', 'قلب الغابة', 'اخترق أغصان الغابة السامة.', 3, 'normal', 5, 180, 2, 65, 1),
('campaign-4', 'campaign-4', 'قمة العاصفة', 'تحدّ صقر العاصفة تحت سماء برقية.', 4, 'normal', 8, 220, 2, 80, 1),
('campaign-5', 'campaign-5', 'ظلال الفراغ', 'واجه حكيم الفراغ وحده.', 5, 'hard', 12, 280, 3, 100, 1),
('campaign-6', 'campaign-6', 'عرش العنقاء', 'المعركة الأخيرة ضد سيد اللهب.', 6, 'hard', 16, 400, 5, 150, 1);

INSERT OR IGNORE INTO tournaments (id, name_ar, description_ar, size, status, reward_coins, reward_gems, reward_xp, starts_at) VALUES
('tournament-founders', 'كأس التأسيس', 'بطولة إقصائية لأربعة متحدين. يتأهل الفائز إلى النهائي تلقائيًا.', 4, 'open', 500, 10, 200, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO event_rewards (id, event_id, name_ar, metric, goal, reward_coins, reward_gems, reward_xp, is_active) VALUES
('event-reward-ranked-win', 'event-journey', 'انتصار مصنف', 'ranked_wins', 1, 150, 3, 60, 1),
('event-reward-ranked-battles', 'event-journey', 'خمس مباريات مصنفة', 'ranked_battles', 5, 250, 4, 90, 1),
('event-reward-tournament-win', 'event-journey', 'فوز في البطولة', 'tournament_wins', 1, 300, 5, 120, 1);

INSERT OR IGNORE INTO game_config (config_key, value_json) VALUES
('rewards.ranked_win_coins', '100'),
('rewards.ranked_win_gems', '3'),
('rewards.ranked_win_xp', '70'),
('rewards.ranked_loss_coins', '25'),
('rewards.ranked_loss_xp', '25'),
('rewards.tournament_win_coins', '120'),
('rewards.tournament_win_gems', '3'),
('rewards.tournament_win_xp', '80'),
('rewards.tournament_loss_coins', '30'),
('rewards.tournament_loss_xp', '30'),
('ranked.rating_win_delta', '25'),
('ranked.rating_loss_delta', '-15');
