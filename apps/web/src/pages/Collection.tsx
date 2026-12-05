import { useEffect, useMemo, useState } from 'react';
import type { CardType, CollectionCard, Element, Rarity } from '@legendary/contracts';
import { CARD_TYPES, CARD_TYPE_NAMES_AR, ELEMENTS, ELEMENT_NAMES_AR, RARITIES, RARITY_NAMES_AR } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { CardDetail, CardTile, type DisplayCard } from '../cards';
import { EmptyState, ErrorBox, Loading, PageTitle, Panel } from '../ui';

export default function Collection() {
  const [cards, setCards] = useState<CollectionCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [type, setType] = useState<CardType | ''>('');
  const [element, setElement] = useState<Element | ''>('');
  const [rarity, setRarity] = useState<Rarity | ''>('');
  const [selected, setSelected] = useState<DisplayCard | null>(null);
  useEffect(() => { void apiRequest<{ cards: CollectionCard[] }>('/collection').then((data) => setCards(data.cards)).catch(setError).finally(() => setLoading(false)); }, []);
  const filtered = useMemo(() => cards.filter((entry) => (!type || entry.card.cardType === type) && (!element || entry.card.element === element) && (!rarity || entry.card.rarity === rarity)), [cards, type, element, rarity]);
  if (loading) return <Loading />;
  return <div className="page-stack">
    <PageTitle title="مجموعة البطاقات" subtitle={`تمتلك ${formatNumber(cards.length)} بطاقة مختلفة.`} />
    <ErrorBox error={error} />
    <Panel className="filter-bar"><label>النوع<select value={type} onChange={(event) => setType(event.target.value as CardType | '')}><option value="">الكل</option>{CARD_TYPES.map((entry) => <option key={entry} value={entry}>{CARD_TYPE_NAMES_AR[entry]}</option>)}</select></label><label>العنصر<select value={element} onChange={(event) => setElement(event.target.value as Element | '')}><option value="">الكل</option>{ELEMENTS.map((entry) => <option key={entry} value={entry}>{ELEMENT_NAMES_AR[entry]}</option>)}</select></label><label>الندرة<select value={rarity} onChange={(event) => setRarity(event.target.value as Rarity | '')}><option value="">الكل</option>{RARITIES.map((entry) => <option key={entry} value={entry}>{RARITY_NAMES_AR[entry]}</option>)}</select></label></Panel>
    {filtered.length === 0 ? <EmptyState title="لا توجد بطاقات مطابقة" description="جرّب تغيير المرشحات أو افتح حزمة جديدة." /> : <div className="card-grid">{filtered.map((entry) => <CardTile key={entry.card.id} card={entry.card} quantity={entry.quantity} onClick={() => setSelected(entry.card)} footer={<small>المستوى {formatNumber(entry.level)}</small>} />)}</div>}
    {selected ? <CardDetail card={selected} onClose={() => setSelected(null)} /> : null}
  </div>;
}
