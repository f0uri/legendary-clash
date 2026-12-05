import type { CardView, Element, Rarity } from '@legendary/contracts';
import { CARD_TYPE_NAMES_AR, ELEMENT_NAMES_AR, RARITY_NAMES_AR } from '@legendary/contracts';
import { assetUrl, formatNumber } from '@legendary/client';

export type DisplayCard = CardView & { imageUrl?: string | null };
const ELEMENT_GLYPHS: Record<Element, string> = {
  fire: '🔥', water: '🌊', nature: '🌿', lightning: '⚡', ice: '❄️', dark: '🌙', light: '☀️', earth: '⛰️', arcane: '🔮',
};

export function cardImage(card: DisplayCard): string | null {
  if (card.imageUrl) return assetUrl(card.imageUrl);
  if (card.imageKey) return assetUrl(`/api/v1/images/${card.imageKey}`);
  return null;
}

export function CardTile({ card, quantity, selected, onClick, footer }: { card: DisplayCard; quantity?: number; selected?: boolean; onClick?: () => void; footer?: React.ReactNode }) {
  const image = cardImage(card);
  return <button type="button" className={`card-tile rarity-${card.rarity} element-${card.element} ${selected ? 'selected' : ''}`} onClick={onClick}>
    <div className="card-art">
      {image ? <img src={image} alt={card.imageAltAr || card.nameAr} loading="lazy" /> : <div className="card-art-fallback"><span>{ELEMENT_GLYPHS[card.element]}</span><small>{ELEMENT_NAMES_AR[card.element]}</small></div>}
      <span className="card-type">{CARD_TYPE_NAMES_AR[card.cardType]}</span>
      {quantity !== undefined ? <span className="card-quantity">×{formatNumber(quantity)}</span> : null}
      {selected ? <span className="card-selected">✓</span> : null}
    </div>
    <div className="card-body">
      <div className="card-name-row"><h3>{card.nameAr}</h3><span className={`rarity-label rarity-text-${card.rarity}`}>{RARITY_NAMES_AR[card.rarity as Rarity]}</span></div>
      <p>{card.descriptionAr}</p>
      {card.cardType === 'monster' ? <div className="card-stats"><span>صحة <b>{formatNumber(card.hp)}</b></span><span>هجوم <b>{formatNumber(card.atk)}</b></span><span>دفاع <b>{formatNumber(card.def)}</b></span></div> : <div className="card-energy">الطاقة: {formatNumber(card.energyCost)}</div>}
      {footer}
    </div>
  </button>;
}

export function CardDetail({ card, onClose }: { card: DisplayCard; onClose: () => void }) {
  const image = cardImage(card);
  return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal card-detail" onMouseDown={(event) => event.stopPropagation()}>
    <div className="modal-header"><h2>تفاصيل البطاقة</h2><button className="icon-btn" onClick={onClose} aria-label="إغلاق">×</button></div>
    <div className={`card-detail-hero rarity-${card.rarity} element-${card.element}`}>
      {image ? <img src={image} alt={card.imageAltAr || card.nameAr} /> : <span>{ELEMENT_GLYPHS[card.element]}</span>}
    </div>
    <div className="card-detail-content">
      <span className={`rarity-label rarity-text-${card.rarity}`}>{RARITY_NAMES_AR[card.rarity]}</span>
      <h2>{card.nameAr}</h2>
      <p>{card.descriptionAr}</p>
      <div className="detail-meta"><span>{CARD_TYPE_NAMES_AR[card.cardType]}</span><span>{ELEMENT_NAMES_AR[card.element]}</span></div>
      {card.cardType === 'monster' ? <div className="detail-stats"><div><b>{formatNumber(card.hp)}</b><span>الصحة</span></div><div><b>{formatNumber(card.atk)}</b><span>الهجوم</span></div><div><b>{formatNumber(card.def)}</b><span>الدفاع</span></div></div> : null}
      {card.skills.length > 0 ? <div className="skill-list"><h3>المهارات</h3>{card.skills.map((skill) => <div key={skill.id}><b>{skill.nameAr}</b><p>{skill.descriptionAr}</p><small>الطاقة {skill.energyCost} · التبريد {skill.cooldown}</small></div>)}</div> : null}
    </div>
  </div></div>;
}
