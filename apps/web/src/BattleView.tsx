import type { BattleAction, BattlePlayerState, BattleState, BattleUnit, PlayerPublic, StatusEffect } from '@legendary/contracts';
import { ELEMENT_NAMES_AR } from '@legendary/contracts';
import { formatNumber } from '@legendary/client';
import { Button, Panel, Progress } from './ui';

const STATUS_NAMES: Record<StatusEffect, string> = {
  burn: 'حرق', poison: 'سم', freeze: 'تجميد', stun: 'ذهول', weaken: 'ضعف',
  shield: 'درع', regeneration: 'تجدد', strengthen: 'تقوية', fortify: 'تدوير',
};
const GLYPHS = { fire: '🔥', water: '🌊', nature: '🌿', lightning: '⚡', ice: '❄️', dark: '🌙', light: '☀️', earth: '⛰️', arcane: '🔮' };

function UnitCard({ unit, active, targetable, onClick }: { unit: BattleUnit; active: boolean; targetable?: boolean; onClick?: () => void }) {
  return <button type="button" className={`battle-unit ${active ? 'active' : ''} ${unit.hp <= 0 ? 'defeated' : ''} ${targetable ? 'targetable' : ''}`} onClick={onClick} disabled={unit.hp <= 0}>
    <div className="unit-art">{GLYPHS[unit.element]}</div>
    <div className="unit-info"><div className="row-between"><b>{unit.nameAr}</b><small>{ELEMENT_NAMES_AR[unit.element]}</small></div><Progress value={unit.hp} max={unit.maxHp} tone={unit.hp / unit.maxHp < 0.3 ? 'red' : 'green'} /><div className="row-between unit-numbers"><span>{formatNumber(unit.hp)} / {formatNumber(unit.maxHp)}</span><span>⚔ {formatNumber(unit.atk)} · ⛨ {formatNumber(unit.def)}</span></div><div className="status-row">{unit.statuses.map((status, index) => <span key={`${status.type}-${index}`} title={`${STATUS_NAMES[status.type]} ${status.power}`}>{STATUS_NAMES[status.type]} {status.duration}</span>)}</div></div>
  </button>;
}

function Team({ player, active, isUser, onSwitch }: { player: BattlePlayerState; active: boolean; isUser: boolean; onSwitch?: (uid: string) => void }) {
  return <div className="battle-team"><div className="team-heading"><h3>{player.nameAr}</h3><span className="energy-pill">الطاقة {formatNumber(player.energy)} / {formatNumber(player.maxEnergy)}</span></div><div className="team-units">{player.team.map((unit) => <UnitCard key={unit.uid} unit={unit} active={unit.uid === player.team[player.activeIndex]?.uid} targetable={isUser && active && unit.hp > 0 && unit.uid !== player.team[player.activeIndex]?.uid} onClick={() => onSwitch?.(unit.uid)} />)}</div></div>;
}

export default function BattleView({ battle, user, onAction, busy }: { battle: BattleState; user: PlayerPublic; onAction: (action: BattleAction) => void; busy: boolean }) {
  const player = battle.players.find((entry) => entry.id === user.id) ?? battle.players[0];
  const enemy = battle.players.find((entry) => entry.id !== player.id) ?? battle.players[1];
  const unit = player.team[player.activeIndex];
  const yourTurn = battle.status === 'active' && battle.activePlayerId === user.id;
  if (!unit) return null;
  return <div className="battle-view">
    <Panel className="battle-status"><div><span className="eyebrow">الدور {formatNumber(battle.turn)}</span><h2>{battle.status === 'finished' ? (battle.winnerId === user.id ? 'النصر لك!' : 'انتهت المعركة') : yourTurn ? 'دورك الآن' : 'دور الخصم'}</h2></div><div className="battle-progress"><span>نسخة الحالة {formatNumber(battle.version)}</span><b>{player.nameAr} ⚔ {enemy.nameAr}</b></div></Panel>
    <Team player={enemy} active={!yourTurn && battle.status === 'active'} isUser={false} />
    <div className="battle-divider"><span>⚔</span></div>
    <Team player={player} active={yourTurn} isUser onSwitch={(uid) => onAction({ type: 'switch', targetUid: uid })} />
    {battle.status === 'active' ? <Panel className="battle-controls">
      <div className="control-section"><h3>إجراءات الوحش</h3><div className="action-buttons"><Button onClick={() => onAction({ type: 'attack' })} disabled={!yourTurn || busy}>هجوم</Button><Button variant="secondary" onClick={() => onAction({ type: 'defend' })} disabled={!yourTurn || busy}>دفاع + طاقة</Button><Button variant="ghost" onClick={() => onAction({ type: 'end_turn' })} disabled={!yourTurn || busy}>إنهاء الدور</Button></div></div>
      <div className="control-section"><h3>المهارات</h3><div className="skill-buttons">{unit.skills.map((skill) => <button key={skill.id} className="skill-button" disabled={!yourTurn || busy || skill.cooldownRemaining > 0 || player.energy < skill.energyCost} onClick={() => onAction({ type: 'skill', skillId: skill.id })}><b>{skill.nameAr}</b><small>{skill.cooldownRemaining > 0 ? `جاهزة بعد ${skill.cooldownRemaining}` : `${skill.energyCost} طاقة`}</small></button>)}</div></div>
      <div className="control-section"><h3>بطاقات الدعم</h3><div className="hand-cards">{player.hand.map((cardId) => { const card = player.supportCards.find((entry) => entry.id === cardId); return card ? <button key={card.id} className="hand-card" disabled={!yourTurn || busy || player.energy < card.energyCost} onClick={() => onAction({ type: 'play_card', cardId: card.id })}><span>{GLYPHS[card.element]}</span><b>{card.nameAr}</b><small>{card.energyCost} طاقة</small></button> : null; })}{player.hand.length === 0 ? <span className="muted">لا توجد بطاقات في اليد.</span> : null}</div></div>
    </Panel> : <Panel className="battle-result"><h2>{battle.winnerId === user.id ? 'أحسنت! حققت النصر' : 'لا بأس، كل معركة تزيد خبرتك'}</h2><p>تمت تسوية المكافآت على الخادم وإضافتها إلى حسابك.</p></Panel>}
    <Panel className="battle-log"><h3>سجل المعركة</h3><div>{battle.log.slice(-10).reverse().map((entry) => <p key={entry.id}><span>د{entry.turn}</span>{entry.messageAr}</p>)}</div></Panel>
  </div>;
}
