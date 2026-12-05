CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  display_name_ar TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  coins INTEGER NOT NULL DEFAULT 300 CHECK (coins >= 0),
  gems INTEGER NOT NULL DEFAULT 10 CHECK (gems >= 0),
  pvp_rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_login_at TEXT
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_rate_limits_expiry ON rate_limits(expires_at);

CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL,
  card_type TEXT NOT NULL CHECK (card_type IN ('monster', 'spell', 'skill', 'equipment', 'special')),
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary', 'mythic')),
  element TEXT NOT NULL CHECK (element IN ('fire', 'water', 'nature', 'lightning', 'ice', 'dark', 'light', 'earth', 'arcane')),
  hp INTEGER NOT NULL DEFAULT 0 CHECK (hp >= 0),
  atk INTEGER NOT NULL DEFAULT 0 CHECK (atk >= 0),
  def INTEGER NOT NULL DEFAULT 0 CHECK (def >= 0),
  energy_cost INTEGER NOT NULL DEFAULT 0 CHECK (energy_cost >= 0),
  image_key TEXT,
  image_alt_ar TEXT NOT NULL DEFAULT '',
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);
CREATE INDEX idx_cards_published ON cards(is_published, card_type);
CREATE INDEX idx_cards_element ON cards(element);

CREATE TABLE skills (
  id TEXT PRIMARY KEY,
  skill_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  effect_type TEXT NOT NULL CHECK (effect_type IN ('damage', 'heal', 'shield', 'energy', 'status', 'buff')),
  power REAL NOT NULL DEFAULT 0,
  energy_cost INTEGER NOT NULL DEFAULT 0 CHECK (energy_cost >= 0),
  cooldown INTEGER NOT NULL DEFAULT 0 CHECK (cooldown >= 0),
  target TEXT NOT NULL CHECK (target IN ('enemy', 'self', 'ally_all', 'enemy_all')),
  element TEXT CHECK (element IN ('fire', 'water', 'nature', 'lightning', 'ice', 'dark', 'light', 'earth', 'arcane')),
  status_effect TEXT CHECK (status_effect IN ('burn', 'poison', 'freeze', 'stun', 'weaken', 'shield', 'regeneration', 'strengthen', 'fortify')),
  status_duration INTEGER NOT NULL DEFAULT 0 CHECK (status_duration >= 0),
  status_power REAL NOT NULL DEFAULT 0,
  buff_stat TEXT CHECK (buff_stat IN ('atk', 'def')),
  is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE card_skills (
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL DEFAULT 0 CHECK (slot >= 0),
  PRIMARY KEY (card_id, skill_id),
  UNIQUE (card_id, slot)
);

CREATE TABLE element_advantages (
  from_element TEXT NOT NULL CHECK (from_element IN ('fire', 'water', 'nature', 'lightning', 'ice', 'dark', 'light', 'earth', 'arcane')),
  to_element TEXT NOT NULL CHECK (to_element IN ('fire', 'water', 'nature', 'lightning', 'ice', 'dark', 'light', 'earth', 'arcane')),
  multiplier REAL NOT NULL CHECK (multiplier > 0 AND multiplier <= 3),
  PRIMARY KEY (from_element, to_element)
);

CREATE TABLE game_config (
  config_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE user_cards (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX idx_user_cards_card ON user_cards(card_id);

CREATE TABLE decks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_one_active_deck ON decks(user_id) WHERE is_active = 1;

CREATE TABLE deck_cards (
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
  slot INTEGER NOT NULL CHECK (slot >= 0 AND slot <= 6),
  is_monster INTEGER NOT NULL CHECK (is_monster IN (0, 1)),
  PRIMARY KEY (deck_id, slot),
  UNIQUE (deck_id, card_id)
);

CREATE TABLE battles (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('pve', 'pvp', 'ranked')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished', 'abandoned')),
  seed INTEGER NOT NULL,
  current_turn INTEGER NOT NULL DEFAULT 1,
  active_player_id TEXT,
  winner_id TEXT,
  state_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  pve_difficulty TEXT CHECK (pve_difficulty IN ('easy', 'normal', 'hard')),
  room_code TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  finished_at TEXT
);
CREATE INDEX idx_battles_status ON battles(status, mode);
CREATE INDEX idx_battles_room ON battles(room_code);

CREATE TABLE battle_players (
  battle_id TEXT NOT NULL REFERENCES battles(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  slot INTEGER NOT NULL CHECK (slot IN (0, 1)),
  is_ai INTEGER NOT NULL DEFAULT 0 CHECK (is_ai IN (0, 1)),
  display_name_ar TEXT NOT NULL,
  team_json TEXT NOT NULL,
  PRIMARY KEY (battle_id, slot),
  UNIQUE (battle_id, user_id)
);

CREATE TABLE battle_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  battle_id TEXT NOT NULL REFERENCES battles(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  turn_number INTEGER NOT NULL,
  action_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_battle_actions_battle ON battle_actions(battle_id, id);

CREATE TABLE battle_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  battle_id TEXT NOT NULL REFERENCES battles(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  message_ar TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (battle_id, sequence)
);

CREATE TABLE reward_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  gems INTEGER NOT NULL DEFAULT 0 CHECK (gems >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  payload_json TEXT NOT NULL DEFAULT '{}',
  applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, source_type, source_id)
);
CREATE INDEX idx_reward_grants_user ON reward_grants(user_id, created_at);

CREATE TABLE daily_claims (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  claim_date TEXT NOT NULL,
  streak INTEGER NOT NULL DEFAULT 1 CHECK (streak >= 1),
  coins INTEGER NOT NULL DEFAULT 0,
  gems INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, claim_date)
);

CREATE TABLE missions (
  id TEXT PRIMARY KEY,
  mission_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  metric TEXT NOT NULL,
  goal INTEGER NOT NULL CHECK (goal > 0),
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_gems INTEGER NOT NULL DEFAULT 0 CHECK (reward_gems >= 0),
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  period_key TEXT NOT NULL DEFAULT 'permanent',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE TABLE player_missions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  claimed INTEGER NOT NULL DEFAULT 0 CHECK (claimed IN (0, 1)),
  period_key TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, mission_id, period_key)
);

CREATE TABLE achievements (
  id TEXT PRIMARY KEY,
  achievement_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  metric TEXT NOT NULL,
  goal INTEGER NOT NULL CHECK (goal > 0),
  reward_coins INTEGER NOT NULL DEFAULT 0,
  reward_gems INTEGER NOT NULL DEFAULT 0,
  reward_xp INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE player_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE packs (
  id TEXT PRIMARY KEY,
  pack_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  price_coins INTEGER NOT NULL DEFAULT 0 CHECK (price_coins >= 0),
  price_gems INTEGER NOT NULL DEFAULT 0 CHECK (price_gems >= 0),
  card_count INTEGER NOT NULL CHECK (card_count > 0 AND card_count <= 20),
  rarity_weights_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE pack_openings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE RESTRICT,
  cost_currency TEXT NOT NULL CHECK (cost_currency IN ('coins', 'gems')),
  cost_amount INTEGER NOT NULL CHECK (cost_amount >= 0),
  cards_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_pack_openings_user ON pack_openings(user_id, created_at);

CREATE TABLE shop_offers (
  id TEXT PRIMARY KEY,
  offer_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('coins', 'gems', 'pack', 'card')),
  item_key TEXT NOT NULL,
  price_currency TEXT NOT NULL CHECK (price_currency IN ('coins', 'gems')),
  price_amount INTEGER NOT NULL CHECK (price_amount >= 0),
  stock INTEGER CHECK (stock >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offer_id TEXT NOT NULL REFERENCES shop_offers(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  price_currency TEXT NOT NULL,
  price_amount INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  config_json TEXT NOT NULL DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE announcements (
  id TEXT PRIMARY KEY,
  title_ar TEXT NOT NULL,
  body_ar TEXT NOT NULL,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE updates (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL UNIQUE,
  title_ar TEXT NOT NULL,
  notes_ar TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  responded_at TEXT,
  CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX idx_friendship_pair ON friendships(requester_id, addressee_id);
CREATE INDEX idx_friendship_addressee ON friendships(addressee_id, status);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_ar TEXT NOT NULL,
  body_ar TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at);

CREATE TABLE rankings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  season TEXT NOT NULL DEFAULT 'season-1',
  rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  ip_hash TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_user_id, created_at DESC);
