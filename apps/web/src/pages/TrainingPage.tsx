import { useCallback, useEffect, useState } from 'react';
import type { BattleAction, BattleState, DeckView } from '@legendary/contracts';
import { apiRequest } from '@legendary/client';
import BattleView from '../BattleView';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function TrainingPage({ user }: { user: import('@legendary/contracts').PlayerPublic }) {
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const data = await apiRequest<{ decks: DeckView[] }>('/decks'); setDecks(data.decks); setDeckId((data.decks.find((deck) => deck.isActive) ?? data.decks[0])?.id ?? ''); }
    catch (caught) { setError(caught); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function start() {
    setBusy(true); setError(null);
    try { setBattle((await apiRequest<{ battle: BattleState }>('/battles/training', { method: 'POST', body: { deckId, difficulty } })).battle); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function action(next: BattleAction) {
    if (!battle) return;
    setBusy(true); setError(null);
    try { setBattle((await apiRequest<{ battle: BattleState }>(`/battles/${battle.id}/actions`, { method: 'POST', body: { action: next } })).battle); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (battle) return <div className="page-stack"><PageTitle title="التدريب" subtitle="تدرّب بحرية دون مكافآت أو تأثير على التقييم." actions={<Button variant="secondary" onClick={() => setBattle(null)}>تدريب جديد</Button>} /><ErrorBox error={error} /><BattleView battle={battle} user={user} onAction={(next) => void action(next)} busy={busy} /></div>;
  return <div className="page-stack"><PageTitle title="التدريب" subtitle="اختبر الفريق والمهارات دون مكافآت أو تغيير في الإحصاءات." /><ErrorBox error={error} /><Panel className="battle-setup"><div className="setup-sigil">✧</div><Field label="الفريق"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}</option>)}</select></Field><Field label="مستوى الخصم"><select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="easy">مبتدئ</option><option value="normal">متحدٍ</option><option value="hard">محترف</option></select></Field><Button onClick={() => void start()} loading={busy} disabled={!deckId}>بدء التدريب</Button></Panel></div>;
}
