import { useCallback, useEffect, useRef, useState } from 'react';
import type { BattleAction, BattleState, DeckView, PlayerPublic, RankedQueueView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import BattleView from '../BattleView';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function RankedPage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [queue, setQueue] = useState<RankedQueueView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const finishedRef = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { const data = await apiRequest<{ decks: DeckView[] }>('/decks'); setDecks(data.decks); setDeckId((data.decks.find((deck) => deck.isActive) ?? data.decks[0])?.id ?? ''); setQueue(await apiRequest<RankedQueueView>('/battles/ranked/queue')); }
    catch (caught) { setError(caught); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!queue?.roomCode || queue.battle?.status !== 'active') return;
    const timer = window.setInterval(() => { void apiRequest<RankedQueueView>('/battles/ranked/queue').then((next) => {
      setQueue(next);
      if (next.battle?.status === 'finished' && !finishedRef.current) { finishedRef.current = true; void apiRequest<{ user: PlayerPublic }>('/auth/me').then((data) => onUser(data.user)).catch(setError); }
    }).catch(setError); }, 2000);
    return () => window.clearInterval(timer);
  }, [queue?.roomCode, queue?.battle?.status, onUser]);
  useEffect(() => {
    if (queue?.status !== 'waiting') return;
    const timer = window.setInterval(() => { void apiRequest<RankedQueueView>('/battles/ranked/queue').then(setQueue).catch(setError); }, 2000);
    return () => window.clearInterval(timer);
  }, [queue?.status]);
  async function join() {
    setBusy(true); setError(null); finishedRef.current = false;
    try { setQueue(await apiRequest<RankedQueueView>('/battles/ranked/queue', { method: 'POST', body: { deckId } })); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true);
    try { await apiRequest('/battles/ranked/queue', { method: 'DELETE' }); setQueue({ status: 'not_queued', rating: user.pvpRating }); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function action(next: BattleAction) {
    if (!queue?.roomCode || !queue.battle) return;
    setBusy(true); setError(null);
    try {
      const response = await apiRequest<{ battle: BattleState }>(`/battles/pvp/room/${queue.roomCode}/actions`, { method: 'POST', body: { action: next } });
      setQueue({ ...queue, battle: response.battle });
      if (response.battle.status === 'finished' && !finishedRef.current) { finishedRef.current = true; onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
    } catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (queue?.battle) return <div className="page-stack"><PageTitle title="القتال المصنف" subtitle="مباراة عادلة تؤثر على تقييمك." actions={<Button variant="secondary" onClick={() => void load()}>تحديث</Button>} /><ErrorBox error={error} /><BattleView battle={queue.battle} user={user} onAction={(next) => void action(next)} busy={busy} /></div>;
  return <div className="page-stack"><PageTitle title="القتال المصنف" subtitle="ادخل طابور المطابقة ليتم إيجاد خصم قريب من تقييمك." /><ErrorBox error={error} /><Panel className="battle-setup"><div className="setup-sigil">♜</div><div className="ranked-rating"><small>تقييمك الحالي</small><b>{formatNumber(user.pvpRating)}</b></div><Field label="الفريق"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}</option>)}</select></Field>{queue?.status === 'waiting' ? <><p>جارٍ البحث عن خصم مناسب...</p><Button variant="secondary" onClick={() => void cancel()} loading={busy}>إلغاء المطابقة</Button></> : <Button onClick={() => void join()} loading={busy} disabled={!deckId}>ابدأ المطابقة</Button>}</Panel></div>;
}
