import { useEffect, useMemo, useState } from 'react';
import type { CollectionCard, DeckCardInput, DeckView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { CardTile, type DisplayCard } from '../cards';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel, SuccessBox } from '../ui';

export default function DeckBuilder() {
  const [collection, setCollection] = useState<CollectionCard[]>([]);
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('فريقي');
  const [cards, setCards] = useState<DeckCardInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [collectionData, deckData] = await Promise.all([apiRequest<{ cards: CollectionCard[] }>('/collection'), apiRequest<{ decks: DeckView[] }>('/decks')]);
      setCollection(collectionData.cards); setDecks(deckData.decks);
      const initial = deckData.decks.find((deck) => deck.isActive) ?? deckData.decks[0];
      if (initial) selectDeck(initial);
      else { setSelectedId(null); setName('فريق جديد'); setCards([]); }
    } catch (caught) { setError(caught); } finally { setLoading(false); }
  }
  function selectDeck(deck: DeckView) {
    setSelectedId(deck.id); setName(deck.nameAr); setCards(deck.cards.map(({ cardId, isMonster }) => ({ cardId, isMonster }))); setMessage('');
  }
  useEffect(() => { void load(); }, []);

  const owned = useMemo(() => new Map(collection.map((entry) => [entry.card.id, entry.card])), [collection]);
  const monsters = cards.filter((card) => card.isMonster);
  const support = cards.filter((card) => !card.isMonster);
  function toggle(card: DisplayCard) {
    const isMonster = card.cardType === 'monster';
    if (cards.some((entry) => entry.cardId === card.id)) setCards(cards.filter((entry) => entry.cardId !== card.id));
    else if (isMonster && monsters.length >= 3) setError('يمكنك اختيار ثلاثة وحوش فقط.');
    else if (!isMonster && support.length >= 4) setError('يمكنك اختيار أربع بطاقات دعم فقط.');
    else { setCards([...cards, { cardId: card.id, isMonster }]); setError(null); }
  }
  async function save() {
    setSaving(true); setError(null); setMessage('');
    try {
      const response = await apiRequest<{ deck: DeckView }>(selectedId ? `/decks/${selectedId}` : '/decks', { method: selectedId ? 'PUT' : 'POST', body: { nameAr: name, cards } });
      setMessage('تم حفظ الفريق بنجاح.');
      const data = await apiRequest<{ decks: DeckView[] }>('/decks'); setDecks(data.decks); selectDeck(response.deck);
    } catch (caught) { setError(caught); } finally { setSaving(false); }
  }
  async function activate(deck: DeckView) {
    try { await apiRequest(`/decks/${deck.id}/activate`, { method: 'POST', body: {} }); await load(); setMessage('تم تفعيل الفريق.'); } catch (caught) { setError(caught); }
  }
  async function remove(deck: DeckView) {
    if (!window.confirm(`هل تريد حذف فريق «${deck.nameAr}»؟`)) return;
    try { await apiRequest(`/decks/${deck.id}`, { method: 'DELETE' }); await load(); } catch (caught) { setError(caught); }
  }
  function newDeck() { setSelectedId(null); setName('فريق جديد'); setCards([]); setMessage(''); }

  if (loading) return <Loading />;
  return <div className="page-stack">
    <PageTitle title="بناء الفريق" subtitle="اختر ثلاثة وحوش وحتى أربع بطاقات دعم." actions={<Button variant="secondary" onClick={newDeck}>فريق جديد</Button>} />
    <ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    <div className="deck-layout">
      <Panel className="deck-editor">
        <div className="panel-heading"><div><h2>الفريق الحالي</h2><p>{selectedId ? 'تعديل فريق محفوظ' : 'إنشاء فريق جديد'}</p></div></div>
        <Field label="اسم الفريق"><input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={40} /></Field>
        <h3 className="slot-title">الوحوش <span>{formatNumber(monsters.length)} / 3</span></h3>
        <div className="deck-slots monsters">{[0, 1, 2].map((index) => { const entry = cards.filter((card) => card.isMonster)[index]; const card = entry ? owned.get(entry.cardId) : null; return card ? <CardTile key={card.id} card={card} selected onClick={() => toggle(card)} /> : <div key={index} className="empty-slot"><span>✦</span><b>موضع وحش</b></div>; })}</div>
        <h3 className="slot-title">بطاقات الدعم <span>{formatNumber(support.length)} / 4</span></h3>
        <div className="deck-slots support">{[0, 1, 2, 3].map((index) => { const entry = cards.filter((card) => !card.isMonster)[index]; const card = entry ? owned.get(entry.cardId) : null; return card ? <CardTile key={card.id} card={card} selected onClick={() => toggle(card)} /> : <div key={index} className="empty-slot small"><span>◇</span><b>موضع دعم</b></div>; })}</div>
        <Button onClick={() => void save()} loading={saving} disabled={monsters.length !== 3}>حفظ الفريق</Button>
      </Panel>
      <Panel>
        <div className="panel-heading"><div><h2>فرقي المحفوظة</h2><p>فعّل فريقًا واحدًا لاستخدامه في القتال.</p></div></div>
        <div className="deck-list">{decks.map((deck) => <div key={deck.id} className={`deck-list-item ${deck.isActive ? 'active' : ''}`}><div><b>{deck.nameAr}</b><small>{deck.isActive ? 'نشط' : 'غير نشط'} · {deck.cards.length} بطاقات</small></div><div><Button variant="ghost" onClick={() => selectDeck(deck)}>تعديل</Button>{!deck.isActive ? <Button variant="secondary" onClick={() => void activate(deck)}>تفعيل</Button> : null}<Button variant="danger" onClick={() => void remove(deck)}>حذف</Button></div></div>)}</div>
      </Panel>
    </div>
    <Panel><div className="panel-heading"><div><h2>اختر من مجموعتك</h2><p>اضغط على البطاقة لإضافتها أو إزالتها. البطاقات غير المنشورة تبقى للعرض فقط.</p></div></div><div className="card-grid collection-picker">{collection.map((entry) => <CardTile key={entry.card.id} card={entry.card} quantity={entry.quantity} selected={cards.some((card) => card.cardId === entry.card.id)} onClick={() => { if (entry.card.isPublished) toggle(entry.card); else setError('هذه البطاقة مؤرشفة أو غير منشورة ولا يمكن إضافتها إلى فريق جديد.'); }} />)}</div></Panel>
  </div>;
}
