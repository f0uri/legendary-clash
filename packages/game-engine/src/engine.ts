import type {
  BattleAction,
  BattleCardSnapshot,
  BattleContext,
  BattleLogEntry,
  BattleMode,
  BattlePlayerState,
  BattleState,
  BattleUnit,
  Element,
  Rarity,
  RuntimeSkill,
  SkillView,
  StatusEffect,
  StatusInstance,
} from '@legendary/contracts';
import { elementMultiplier, type ElementAdvantage } from './elements.js';
import { nextRandom, randomInt, shuffle } from './rng.js';

export interface BattleParticipantInput {
  id: string;
  nameAr: string;
  monsters: BattleCardSnapshot[];
  support: BattleCardSnapshot[];
}

export interface CreateBattleInput {
  id: string;
  mode: BattleMode;
  context?: BattleContext;
  seed: number;
  players: [BattleParticipantInput, BattleParticipantInput];
  advantages?: ElementAdvantage[];
  settings?: {
    startingEnergy?: number;
    maxEnergy?: number;
    openingHandSize?: number;
    maxHandSize?: number;
    criticalChance?: number;
  };
}

export class GameRuleError extends Error {
  constructor(
    public readonly code: string,
    messageAr: string,
  ) {
    super(messageAr);
    this.name = 'GameRuleError';
  }
}

function makeUnit(card: BattleCardSnapshot, ownerId: string, index: number): BattleUnit {
  return {
    uid: `${ownerId}:${card.id}:${index}`,
    cardId: card.id,
    nameAr: card.nameAr,
    element: card.element,
    rarity: card.rarity,
    maxHp: Math.max(1, Math.round(card.hp)),
    hp: Math.max(1, Math.round(card.hp)),
    atk: Math.max(1, Math.round(card.atk)),
    def: Math.max(0, Math.round(card.def)),
    skills: card.skills.map((skill) => ({ ...skill, cooldownRemaining: 0 })),
    statuses: [],
  };
}

function validateParticipant(participant: BattleParticipantInput): void {
  if (participant.monsters.length !== 3) {
    throw new GameRuleError('INVALID_TEAM', 'يجب أن يحتوي الفريق على ثلاثة وحوش بالضبط.');
  }
  if (participant.support.length > 4) {
    throw new GameRuleError('INVALID_DECK', 'يمكن حمل أربع بطاقات دعم كحد أقصى.');
  }
  if (participant.monsters.some((card) => card.cardType !== 'monster')) {
    throw new GameRuleError('INVALID_TEAM', 'جميع بطاقات الفريق الأساسية يجب أن تكون من نوع وحش.');
  }
  if (participant.support.some((card) => card.cardType === 'monster')) {
    throw new GameRuleError('INVALID_DECK', 'بطاقات الدعم لا يمكن أن تكون وحوشًا.');
  }
  if (new Set(participant.monsters.map((card) => card.id)).size !== 3) {
    throw new GameRuleError('INVALID_TEAM', 'لا يمكن تكرار البطاقة نفسها داخل الفريق.');
  }
  if (new Set(participant.support.map((card) => card.id)).size !== participant.support.length) {
    throw new GameRuleError('INVALID_DECK', 'لا يمكن تكرار بطاقة الدعم نفسها.');
  }
}

function makePlayer(
  participant: BattleParticipantInput,
  drawPile: string[],
  settings: NonNullable<CreateBattleInput['settings']>,
): BattlePlayerState {
  const openingHandSize = settings.openingHandSize ?? 3;
  return {
    id: participant.id,
    nameAr: participant.nameAr,
    team: participant.monsters.map((card, index) => makeUnit(card, participant.id, index)),
    activeIndex: 0,
    supportCards: participant.support.map((card) => ({ ...card, skills: card.skills.map((skill) => ({ ...skill })) })),
    hand: drawPile.slice(0, openingHandSize),
    drawPile: drawPile.slice(openingHandSize),
    discard: [],
    energy: settings.startingEnergy ?? 2,
    maxEnergy: settings.maxEnergy ?? 6,
    maxHandSize: settings.maxHandSize ?? 5,
  };
}

function addLog(state: BattleState, kind: BattleLogEntry['kind'], messageAr: string, actorId: string | null = null): void {
  state.log.push({
    id: `${state.id}:${state.version}:${state.log.length + 1}`,
    turn: state.turn,
    actorId,
    messageAr,
    kind,
  });
  if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
}

export function createBattle(input: CreateBattleInput): BattleState {
  input.players.forEach(validateParticipant);
  const [firstDraw, firstRng] = shuffle(input.players[0].support.map((card) => card.id), input.seed);
  const [secondDraw, secondRng] = shuffle(input.players[1].support.map((card) => card.id), firstRng);
  const settings = input.settings ?? {};
  const state: BattleState = {
    id: input.id,
    mode: input.mode,
    context: input.context,
    status: 'active',
    seed: input.seed >>> 0,
    rngState: secondRng,
    criticalChance: settings.criticalChance ?? 0.1,
    turn: 1,
    activePlayerId: input.players[0].id,
    players: [makePlayer(input.players[0], firstDraw, settings), makePlayer(input.players[1], secondDraw, settings)],
    winnerId: null,
    log: [],
    version: 1,
  };
  addLog(state, 'system', 'بدأت المعركة. بالتوفيق للمتحدين!');
  addLog(state, 'turn', `الدور الأول للاعب ${state.players[0]?.nameAr ?? ''}.`);
  return state;
}

function activeUnit(player: BattlePlayerState): BattleUnit {
  const unit = player.team[player.activeIndex];
  if (!unit) throw new GameRuleError('NO_ACTIVE_UNIT', 'لا يوجد وحش نشط.');
  return unit;
}

function otherPlayer(state: BattleState, playerId: string): BattlePlayerState {
  const player = state.players.find((entry) => entry.id !== playerId);
  if (!player) throw new GameRuleError('INVALID_PLAYER', 'الطرف الآخر غير موجود.');
  return player;
}

function findUnit(state: BattleState, uid: string): { player: BattlePlayerState; unit: BattleUnit } {
  for (const player of state.players) {
    const unit = player.team.find((entry) => entry.uid === uid);
    if (unit) return { player, unit };
  }
  throw new GameRuleError('INVALID_TARGET', 'الهدف غير موجود.');
}

function statusPower(unit: BattleUnit, type: StatusEffect): number {
  return unit.statuses.filter((status) => status.type === type).reduce((sum, status) => sum + status.power, 0);
}

function effectiveAttack(unit: BattleUnit): number {
  return Math.max(1, unit.atk + statusPower(unit, 'strengthen') - statusPower(unit, 'weaken'));
}

function effectiveDefense(unit: BattleUnit): number {
  return Math.max(0, unit.def + statusPower(unit, 'fortify'));
}

function addStatus(target: BattleUnit, type: StatusEffect, power: number, duration: number, sourceUid: string | null): void {
  if (type === 'shield') {
    const existing = target.statuses.find((status) => status.type === 'shield');
    if (existing) {
      existing.power += power;
      existing.duration = Math.max(existing.duration, duration);
      return;
    }
  }
  const existing = target.statuses.find((status) => status.type === type);
  if (existing) {
    existing.power = Math.max(existing.power, power);
    existing.duration = Math.max(existing.duration, duration);
    existing.sourceUid = sourceUid;
    return;
  }
  target.statuses.push({ type, power, duration, sourceUid });
}

function consumeShield(target: BattleUnit, incoming: number): number {
  let remaining = incoming;
  for (const status of target.statuses.filter((entry) => entry.type === 'shield')) {
    const absorbed = Math.min(status.power, remaining);
    status.power -= absorbed;
    remaining -= absorbed;
    if (remaining <= 0) break;
  }
  target.statuses = target.statuses.filter((status) => status.type !== 'shield' || status.power > 0);
  return remaining;
}

function damageUnit(
  state: BattleState,
  target: BattleUnit,
  rawAmount: number,
  attacker: BattleUnit,
  advantages: readonly ElementAdvantage[],
  label: string,
): number {
  const varianceRoll = nextRandom(state.rngState);
  state.rngState = varianceRoll[1];
  const variance = 0.9 + varianceRoll[0] * 0.2;
  const elemental = elementMultiplier(attacker.element, target.element, advantages);
  const critRoll = nextRandom(state.rngState);
  state.rngState = critRoll[1];
  const critical = critRoll[0] < state.criticalChance;
  const criticalMultiplier = critical ? 1.5 : 1;
  const defense = effectiveDefense(target) * 0.55;
  const beforeShield = Math.max(1, Math.round((rawAmount * variance + defense * 0 - defense) * elemental * criticalMultiplier));
  const hpDamage = consumeShield(target, beforeShield);
  target.hp = Math.max(0, target.hp - hpDamage);
  addLog(
    state,
    'attack',
    `${label}: ${target.nameAr} يتلقى ${hpDamage} ضررًا${critical ? ' مع ضربة حرجة' : ''}${elemental > 1 ? ' وعنصرًا فعالًا' : ''}.`,
    state.activePlayerId,
  );
  return hpDamage;
}

function resolveTargets(
  state: BattleState,
  player: BattlePlayerState,
  target: SkillView['target'],
  targetUid?: string,
): BattleUnit[] {
  const enemy = otherPlayer(state, player.id);
  if (target === 'enemy_all') return enemy.team.filter((unit) => unit.hp > 0);
  if (target === 'ally_all') return player.team.filter((unit) => unit.hp > 0);
  if (target === 'self') return [activeUnit(player)];
  const uid = targetUid ?? activeUnit(enemy).uid;
  return [findUnit(state, uid).unit];
}

function resolveSkill(
  state: BattleState,
  casterPlayer: BattlePlayerState,
  caster: BattleUnit,
  skill: SkillView,
  targetUid: string | undefined,
  advantages: readonly ElementAdvantage[],
  sourceLabel: string,
): void {
  const targets = resolveTargets(state, casterPlayer, skill.target, targetUid);
  for (const target of targets) {
    if (target.hp <= 0 && skill.effectType !== 'heal') continue;
    switch (skill.effectType) {
      case 'damage': {
        const raw = effectiveAttack(caster) * skill.power + skill.statusPower;
        damageUnit(state, target, raw, caster, advantages, sourceLabel);
        break;
      }
      case 'heal': {
        const amount = Math.min(target.maxHp - target.hp, Math.max(1, Math.round(target.maxHp * skill.power + skill.statusPower)));
        target.hp += amount;
        addLog(state, 'skill', `${sourceLabel}: يستعيد ${target.nameAr} ${amount} صحة.`, casterPlayer.id);
        break;
      }
      case 'shield': {
        const amount = Math.max(1, Math.round(target.maxHp * skill.power + skill.statusPower));
        addStatus(target, 'shield', amount, 2, caster.uid);
        addLog(state, 'skill', `${sourceLabel}: يمنح ${target.nameAr} درعًا بقيمة ${amount}.`, casterPlayer.id);
        break;
      }
      case 'energy': {
        casterPlayer.energy = Math.min(casterPlayer.maxEnergy, casterPlayer.energy + Math.round(skill.power));
        addLog(state, 'skill', `${sourceLabel}: يستعيد ${Math.round(skill.power)} طاقة.`, casterPlayer.id);
        break;
      }
      case 'status': {
        if (!skill.statusEffect) throw new GameRuleError('INVALID_SKILL', 'مهارة الحالة لا تحدد حالة صالحة.');
        addStatus(target, skill.statusEffect, skill.statusPower, skill.statusDuration, caster.uid);
        const namesAr: Record<StatusEffect, string> = {
          burn: 'الحرق', poison: 'التسمم', freeze: 'التجميد', stun: 'الذهول',
          weaken: 'الضعف', shield: 'الدرع', regeneration: 'التجدد', strengthen: 'التقوية', fortify: 'التدوير',
        };
        addLog(state, 'skill', `${sourceLabel}: يفرض ${namesAr[skill.statusEffect]} على ${target.nameAr}.`, casterPlayer.id);
        break;
      }
      case 'buff': {
        if (!skill.buffStat) throw new GameRuleError('INVALID_SKILL', 'مهارة التقوية لا تحدد إحصاءً.');
        addStatus(target, skill.buffStat === 'atk' ? 'strengthen' : 'fortify', skill.statusPower, skill.statusDuration, caster.uid);
        addLog(state, 'skill', `${sourceLabel}: يقوي ${target.nameAr} لمدة ${skill.statusDuration} أدوار.`, casterPlayer.id);
        break;
      }
    }
  }
}

function ensureActiveMonster(player: BattlePlayerState): void {
  if (activeUnit(player).hp > 0) return;
  const nextIndex = player.team.findIndex((unit) => unit.hp > 0);
  if (nextIndex >= 0) player.activeIndex = nextIndex;
}

function tickStatuses(state: BattleState, player: BattlePlayerState): void {
  for (const unit of player.team) {
    if (unit.hp <= 0) continue;
    const burn = statusPower(unit, 'burn');
    const poison = statusPower(unit, 'poison');
    const regeneration = statusPower(unit, 'regeneration');
    if (burn > 0) {
      unit.hp = Math.max(0, unit.hp - burn);
      addLog(state, 'status', `${unit.nameAr} يتضرر ${burn} من الحرق.`, player.id);
    }
    if (poison > 0) {
      unit.hp = Math.max(0, unit.hp - poison);
      addLog(state, 'status', `${unit.nameAr} يتضرر ${poison} من السم.`, player.id);
    }
    if (regeneration > 0) {
      const healed = Math.min(unit.maxHp - unit.hp, regeneration);
      unit.hp += healed;
      if (healed > 0) addLog(state, 'status', `${unit.nameAr} يستعيد ${healed} صحة من التجدد.`, player.id);
    }
    unit.statuses = unit.statuses
      .map((status) => ({ ...status, duration: status.duration - 1 }))
      .filter((status) => status.duration > 0 && (status.type !== 'shield' || status.power > 0));
  }
}

function drawSupportCard(player: BattlePlayerState): void {
  if (player.hand.length >= player.maxHandSize) return;
  const cardId = player.drawPile.shift();
  if (cardId) player.hand.push(cardId);
}

function startTurn(state: BattleState): void {
  const player = state.players.find((entry) => entry.id === state.activePlayerId);
  if (!player) throw new GameRuleError('INVALID_PLAYER', 'اللاعب النشط غير موجود.');
  ensureActiveMonster(player);
  for (const unit of player.team) {
    unit.skills = unit.skills.map((skill) => ({ ...skill, cooldownRemaining: Math.max(0, skill.cooldownRemaining - 1) }));
  }
  tickStatuses(state, player);
  ensureActiveMonster(player);
  player.energy = Math.min(player.maxEnergy, player.energy + 1);
  drawSupportCard(player);
  addLog(state, 'turn', `بدأ الدور ${state.turn} للاعب ${player.nameAr}.`, player.id);
}

function checkVictory(state: BattleState): void {
  const defeated = state.players.filter((player) => player.team.every((unit) => unit.hp <= 0));
  if (defeated.length === 0) return;
  const winner = state.players.find((player) => player.team.some((unit) => unit.hp > 0)) ?? null;
  state.status = 'finished';
  state.winnerId = winner?.id ?? null;
  addLog(state, 'victory', winner ? `فاز ${winner.nameAr} في المعركة!` : 'انتهت المعركة بالتعادل.', winner?.id ?? null);
}

function requireActionAllowed(state: BattleState, player: BattlePlayerState, unit: BattleUnit, action: BattleAction): void {
  if (action.type === 'end_turn') return;
  if (unit.statuses.some((status) => status.type === 'freeze' || status.type === 'stun')) {
    throw new GameRuleError('UNIT_DISABLED', 'الوحش مصاب بالتجميد أو الذهول. أنهِ الدور لتجاوز الحالة.');
  }
  if (player.energy < 1 && action.type !== 'attack') {
    throw new GameRuleError('NOT_ENOUGH_ENERGY', 'الطاقة غير كافية.');
  }
}

export function performAction(
  currentState: BattleState,
  actorId: string,
  action: BattleAction,
  advantages: readonly ElementAdvantage[] = [],
): BattleState {
  if (currentState.status !== 'active') throw new GameRuleError('BATTLE_FINISHED', 'انتهت المعركة بالفعل.');
  if (currentState.activePlayerId !== actorId) throw new GameRuleError('NOT_YOUR_TURN', 'ليس دورك حاليًا.');
  const state = structuredClone(currentState);
  const player = state.players.find((entry) => entry.id === actorId);
  if (!player) throw new GameRuleError('INVALID_PLAYER', 'اللاعب غير موجود.');
  const enemy = otherPlayer(state, actorId);
  const unit = activeUnit(player);
  requireActionAllowed(state, player, unit, action);
  state.version += 1;

  switch (action.type) {
    case 'attack': {
      const targetUid = action.targetUid ?? activeUnit(enemy).uid;
      const target = findUnit(state, targetUid).unit;
      if (target.hp <= 0) throw new GameRuleError('INVALID_TARGET', 'لا يمكن مهاجمة وحش منهزم.');
      damageUnit(state, target, effectiveAttack(unit), unit, advantages, `هجوم ${unit.nameAr}`);
      ensureActiveMonster(enemy);
      break;
    }
    case 'skill': {
      const skill = unit.skills.find((entry) => entry.id === action.skillId);
      if (!skill) throw new GameRuleError('SKILL_NOT_FOUND', 'المهارة غير موجودة على هذا الوحش.');
      if (skill.cooldownRemaining > 0) throw new GameRuleError('SKILL_COOLDOWN', `المهارة جاهزة بعد ${skill.cooldownRemaining} أدوار.`);
      if (player.energy < skill.energyCost) throw new GameRuleError('NOT_ENOUGH_ENERGY', 'الطاقة غير كافية لتفعيل المهارة.');
      player.energy -= skill.energyCost;
      skill.cooldownRemaining = skill.cooldown + 1;
      resolveSkill(state, player, unit, skill, action.targetUid, advantages, skill.nameAr);
      ensureActiveMonster(enemy);
      break;
    }
    case 'defend': {
      const amount = effectiveDefense(unit) + 8;
      addStatus(unit, 'shield', amount, 2, unit.uid);
      player.energy = Math.min(player.maxEnergy, player.energy + 1);
      addLog(state, 'skill', `${unit.nameAr} يتخذ وضع الدفاع ويستعيد طاقة ويحصل على درع ${amount}.`, player.id);
      break;
    }
    case 'play_card': {
      if (!player.hand.includes(action.cardId)) throw new GameRuleError('CARD_NOT_IN_HAND', 'البطاقة ليست في يدك.');
      const card = player.supportCards.find((entry) => entry.id === action.cardId);
      if (!card) throw new GameRuleError('CARD_NOT_IN_HAND', 'بيانات بطاقة الدعم غير متاحة.');
      if (player.energy < card.energyCost) throw new GameRuleError('NOT_ENOUGH_ENERGY', 'الطاقة غير كافية لاستخدام البطاقة.');
      const skill = card.skills[0];
      if (!skill) throw new GameRuleError('INVALID_CARD', 'بطاقة الدعم لا تحتوي على تأثير.');
      player.energy -= card.energyCost;
      player.hand = player.hand.filter((id) => id !== card.id);
      player.discard.push(card.id);
      resolveSkill(state, player, unit, skill, action.targetUid, advantages, card.nameAr);
      ensureActiveMonster(enemy);
      break;
    }
    case 'switch': {
      if (player.energy < 1) throw new GameRuleError('NOT_ENOUGH_ENERGY', 'تحتاج طاقة واحدة لتبديل الوحش.');
      const target = player.team.find((entry) => entry.uid === action.targetUid);
      if (!target || target.hp <= 0 || target.uid === unit.uid) throw new GameRuleError('INVALID_TARGET', 'اختر وحشًا حيًا آخر.');
      player.energy -= 1;
      player.activeIndex = player.team.indexOf(target);
      addLog(state, 'turn', `${player.nameAr} بدل الوحش النشط إلى ${target.nameAr}.`, player.id);
      break;
    }
    case 'end_turn': {
      const next = enemy;
      state.activePlayerId = next.id;
      state.turn += 1;
      startTurn(state);
      checkVictory(state);
      break;
    }
  }

  if (action.type !== 'end_turn') checkVictory(state);
  return state;
}
