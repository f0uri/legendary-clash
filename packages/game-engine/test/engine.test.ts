import { describe, expect, it } from 'vitest';
import type { BattleCardSnapshot, Element, SkillView } from '@legendary/contracts';
import { createBattle, elementMultiplier, GameRuleError, performAction, type BattleParticipantInput } from '../src/index.js';

function skill(overrides: Partial<SkillView> = {}): SkillView {
  return {
    id: 'skill-strike',
    key: 'strike',
    nameAr: 'الضربة السحرية',
    descriptionAr: 'ضربة سحرية قوية.',
    effectType: 'damage',
    power: 1.5,
    energyCost: 2,
    cooldown: 1,
    target: 'enemy',
    element: null,
    statusEffect: null,
    statusDuration: 0,
    statusPower: 0,
    buffStat: null,
    ...overrides,
  };
}

function card(id: string, element: Element = 'fire', skills: SkillView[] = []): BattleCardSnapshot {
  return {
    id,
    slug: id,
    nameAr: id,
    cardType: 'monster',
    rarity: 'common',
    element,
    hp: 100,
    atk: 25,
    def: 10,
    energyCost: 0,
    skills,
  };
}

function support(id: string, effect: SkillView): BattleCardSnapshot {
  return { ...card(id, 'arcane', [effect]), cardType: 'spell', energyCost: 1, hp: 0, atk: 0, def: 0 };
}

function participant(id: string, monsters = [card(`${id}-1`), card(`${id}-2`, 'water'), card(`${id}-3`, 'nature')], supportCards: BattleCardSnapshot[] = []): BattleParticipantInput {
  return { id, nameAr: id, monsters, support: supportCards };
}

function battle(seed = 42) {
  return createBattle({
    id: 'battle-test',
    mode: 'pve',
    seed,
    players: [participant('player'), participant('enemy')],
  });
}

describe('motor de bataille', () => {
  it('creates a valid 3-monster battle and deals opening hands deterministically', () => {
    const first = createBattle({
      id: 'same', mode: 'pve', seed: 123,
      players: [participant('a', undefined, [support('s1', skill()), support('s2', skill()), support('s3', skill())]), participant('b')],
    });
    const second = createBattle({
      id: 'same', mode: 'pve', seed: 123,
      players: [participant('a', undefined, [support('s1', skill()), support('s2', skill()), support('s3', skill())]), participant('b')],
    });
    expect(first.players[0].team).toHaveLength(3);
    expect(first.players[0].hand).toHaveLength(3);
    expect(first).toEqual(second);
  });

  it('rejects teams that do not contain exactly three unique monsters', () => {
    expect(() => createBattle({ id: 'bad', mode: 'pve', seed: 1, players: [participant('a', [card('x')]), participant('b')] })).toThrow(GameRuleError);
  });

  it('enforces turn ownership and never trusts an out-of-turn action', () => {
    const state = battle();
    expect(() => performAction(state, 'enemy', { type: 'attack' })).toThrow(/ليس دورك/);
  });

  it('calculates attack damage on the server and advances the turn', () => {
    const initial = battle(7);
    const enemyHp = initial.players[1].team[0]!.hp;
    const next = performAction(initial, 'player', { type: 'attack' });
    expect(next.players[1].team[0]!.hp).toBeLessThan(enemyHp);
    expect(next.activePlayerId).toBe('player');
    const afterEnd = performAction(next, 'player', { type: 'end_turn' });
    expect(afterEnd.activePlayerId).toBe('enemy');
    expect(afterEnd.turn).toBe(2);
  });

  it('spends skill energy and applies cooldown', () => {
    const state = createBattle({
      id: 'skills', mode: 'pve', seed: 3,
      players: [participant('a', [card('a1', 'fire', [skill()]), card('a2'), card('a3')]), participant('b')],
    });
    const next = performAction(state, 'a', { type: 'skill', skillId: 'skill-strike' });
    expect(next.players[0].energy).toBe(0);
    expect(next.players[0].team[0]!.skills[0]!.cooldownRemaining).toBe(2);
    expect(() => performAction(next, 'a', { type: 'skill', skillId: 'skill-strike' })).toThrow(/الطاقة|جاهزة/);
  });

  it('defends with a shield and restores energy', () => {
    const state = battle();
    const next = performAction(state, 'player', { type: 'defend' });
    expect(next.players[0].energy).toBe(3);
    expect(next.players[0].team[0]!.statuses.some((status) => status.type === 'shield')).toBe(true);
  });

  it('plays a support card from hand and moves it to discard', () => {
    const heal = skill({ id: 'heal', effectType: 'heal', power: 0.3, target: 'self', energyCost: 0 });
    const state = createBattle({
      id: 'support', mode: 'pve', seed: 5,
      players: [participant('a', undefined, [support('heal-card', heal)]), participant('b')],
    });
    const next = performAction(state, 'a', { type: 'play_card', cardId: 'heal-card' });
    expect(next.players[0].hand).not.toContain('heal-card');
    expect(next.players[0].discard).toContain('heal-card');
    expect(next.players[0].energy).toBe(1);
  });

  it('applies elemental advantages and permits configured overrides', () => {
    expect(elementMultiplier('fire', 'nature')).toBe(1.25);
    expect(elementMultiplier('fire', 'water')).toBe(1);
    expect(elementMultiplier('fire', 'water', [{ from: 'fire', to: 'water', multiplier: 1.5 }])).toBe(1.5);
  });

  it('finishes the battle and identifies a winner when a team is defeated', () => {
    let state = battle(11);
    state.players[1].team.forEach((unit) => { unit.hp = 1; });
    state.players[0].team[0]!.atk = 999;
    const next = performAction(state, 'player', { type: 'attack' });
    expect(next.players[1].team[0]!.hp).toBe(0);
    expect(next.status).toBe('active');
    for (let turn = 0; turn < 3; turn += 1) {
      state = performAction(state, 'player', { type: 'end_turn' });
      state = performAction(state, 'enemy', { type: 'end_turn' });
      state = performAction(state, 'player', { type: 'attack' });
    }
    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe('player');
    expect(() => performAction(state, 'player', { type: 'attack' })).toThrow(/انتهت/);
  });
});
