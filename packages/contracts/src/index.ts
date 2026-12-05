export const ELEMENTS = ['fire', 'water', 'nature', 'lightning', 'ice', 'dark', 'light', 'earth', 'arcane'] as const;
export type Element = (typeof ELEMENTS)[number];

export const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

export const CARD_TYPES = ['monster', 'spell', 'skill', 'equipment', 'special'] as const;
export type CardType = (typeof CARD_TYPES)[number];

export const STATUS_EFFECTS = ['burn', 'poison', 'freeze', 'stun', 'weaken', 'shield', 'regeneration', 'strengthen', 'fortify'] as const;
export type StatusEffect = (typeof STATUS_EFFECTS)[number];

export const BATTLE_MODES = ['pve', 'pvp', 'ranked', 'campaign', 'tournament', 'training'] as const;
export type BattleMode = (typeof BATTLE_MODES)[number];

export interface BattleContext {
  campaignStageId?: string;
  tournamentId?: string;
  tournamentMatchId?: string;
}

export interface SkillView {
  id: string;
  key: string;
  nameAr: string;
  descriptionAr: string;
  effectType: 'damage' | 'heal' | 'shield' | 'energy' | 'status' | 'buff';
  power: number;
  energyCost: number;
  cooldown: number;
  target: 'enemy' | 'self' | 'ally_all' | 'enemy_all';
  element: Element | null;
  statusEffect: StatusEffect | null;
  statusDuration: number;
  statusPower: number;
  buffStat: 'atk' | 'def' | null;
}

export interface CardView {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  cardType: CardType;
  rarity: Rarity;
  element: Element;
  hp: number;
  atk: number;
  def: number;
  energyCost: number;
  imageKey: string | null;
  imageAltAr: string;
  isPublished: boolean;
  version: number;
  skills: SkillView[];
}

export interface CollectionCard {
  card: CardView;
  quantity: number;
  level: number;
  xp: number;
}

export interface DeckCardInput {
  cardId: string;
  isMonster: boolean;
}

export interface DeckView {
  id: string;
  nameAr: string;
  isActive: boolean;
  cards: Array<DeckCardInput & { card: CardView }>;
}

export interface PlayerPublic {
  id: string;
  email: string;
  displayNameAr: string;
  avatarUrl: string | null;
  role: 'player' | 'admin';
  level: number;
  xp: number;
  coins: number;
  gems: number;
  pvpRating: number;
  wins: number;
  losses: number;
}

export interface AuthResponse {
  user: PlayerPublic;
  csrfToken: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    messageAr: string;
    details?: unknown;
  };
}

export interface BattleLogEntry {
  id: string;
  turn: number;
  actorId: string | null;
  messageAr: string;
  kind: 'system' | 'attack' | 'skill' | 'status' | 'turn' | 'victory';
}

export interface RuntimeSkill extends SkillView {
  cooldownRemaining: number;
}

export interface StatusInstance {
  type: StatusEffect;
  power: number;
  duration: number;
  sourceUid: string | null;
}

export interface BattleUnit {
  uid: string;
  cardId: string;
  nameAr: string;
  element: Element;
  rarity: Rarity;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  skills: RuntimeSkill[];
  statuses: StatusInstance[];
}

export interface BattleCardSnapshot {
  id: string;
  slug: string;
  nameAr: string;
  cardType: CardType;
  rarity: Rarity;
  element: Element;
  hp: number;
  atk: number;
  def: number;
  energyCost: number;
  skills: SkillView[];
}

export interface BattlePlayerState {
  id: string;
  nameAr: string;
  team: BattleUnit[];
  activeIndex: number;
  supportCards: BattleCardSnapshot[];
  hand: string[];
  drawPile: string[];
  discard: string[];
  energy: number;
  maxEnergy: number;
  maxHandSize: number;
}

export interface BattleState {
  id: string;
  mode: BattleMode;
  context?: BattleContext;
  status: 'active' | 'finished';
  seed: number;
  rngState: number;
  criticalChance: number;
  turn: number;
  activePlayerId: string;
  players: [BattlePlayerState, BattlePlayerState];
  winnerId: string | null;
  log: BattleLogEntry[];
  version: number;
}

export type BattleAction =
  | { type: 'attack'; targetUid?: string }
  | { type: 'skill'; skillId: string; targetUid?: string }
  | { type: 'defend' }
  | { type: 'play_card'; cardId: string; targetUid?: string }
  | { type: 'switch'; targetUid: string }
  | { type: 'end_turn' };

export interface BattleActionRequest {
  action: BattleAction;
}

export interface ProgressView {
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  coins: number;
  gems: number;
  dailyAvailable: boolean;
  streak: number;
  missions: Array<{
    id: string;
    nameAr: string;
    descriptionAr: string;
    progress: number;
    goal: number;
    rewardCoins: number;
    rewardGems: number;
    rewardXp: number;
    completed: boolean;
    claimed: boolean;
  }>;
  achievements: Array<{
    id: string;
    key: string;
    nameAr: string;
    descriptionAr: string;
    unlocked: boolean;
  }>;
}

export interface PackView {
  id: string;
  key: string;
  nameAr: string;
  descriptionAr: string;
  priceCoins: number;
  priceGems: number;
  cardCount: number;
  isActive: boolean;
}

export interface ShopOfferView {
  id: string;
  key: string;
  nameAr: string;
  descriptionAr: string;
  itemType: 'coins' | 'gems' | 'pack' | 'card';
  itemKey: string;
  priceCurrency: 'coins' | 'gems';
  priceAmount: number;
  stock: number | null;
  isActive: boolean;
}

export interface CampaignStageView {
  id: string;
  key: string;
  nameAr: string;
  descriptionAr: string;
  ordinal: number;
  difficulty: 'easy' | 'normal' | 'hard';
  enemyLevel: number;
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  unlocked: boolean;
  completed: boolean;
  stars: number;
  bestTurns: number | null;
}

export interface RankedQueueView {
  status: 'not_queued' | 'waiting' | 'matched';
  rating: number;
  roomCode?: string;
  battle?: BattleState;
}

export interface TournamentParticipantView {
  userId: string;
  displayNameAr: string;
  seed: number;
  status: 'joined' | 'eliminated' | 'champion';
}

export interface TournamentMatchView {
  id: string;
  round: number;
  slot: number;
  player1Id: string;
  player2Id: string;
  player1NameAr: string;
  player2NameAr: string;
  winnerId: string | null;
  battleId: string | null;
  roomCode: string | null;
  status: 'pending' | 'active' | 'finished';
}

export interface TournamentView {
  id: string;
  nameAr: string;
  descriptionAr: string;
  size: number;
  status: 'open' | 'active' | 'finished';
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  championUserId: string | null;
  participantCount: number;
  joined: boolean;
  participants: TournamentParticipantView[];
  matches: TournamentMatchView[];
}

export interface EventRewardView {
  id: string;
  eventId: string;
  eventNameAr: string;
  nameAr: string;
  metric: 'ranked_wins' | 'ranked_battles' | 'tournament_wins' | 'tournament_battles';
  goal: number;
  progress: number;
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  completed: boolean;
  claimed: boolean;
}

export const ELEMENT_NAMES_AR: Record<Element, string> = {
  fire: 'نار',
  water: 'ماء',
  nature: 'طبيعة',
  lightning: 'برق',
  ice: 'جليد',
  dark: 'ظلام',
  light: 'نور',
  earth: 'أرض',
  arcane: 'سحر',
};

export const RARITY_NAMES_AR: Record<Rarity, string> = {
  common: 'شائع',
  rare: 'نادر',
  epic: 'ملحمي',
  legendary: 'أسطوري',
  mythic: 'خرافي',
};

export const CARD_TYPE_NAMES_AR: Record<CardType, string> = {
  monster: 'وحش',
  spell: 'تعويذة',
  skill: 'مهارة',
  equipment: 'تجهيز',
  special: 'بطاقة خاصة',
};
