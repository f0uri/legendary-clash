import { useCallback, useEffect, useState } from 'react';
import type { BattleAction, BattleState, DeckView, PlayerPublic } from '@legendary/contracts';
import { apiRequest } from '@legendary/client';
import BattleView from '../BattleView';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function BattlePage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadSetup = useCallback(async () => {
    setLoading(true);
    try {
      const [deckData, battleData] = await Promise.all([apiRequest<{ decks: DeckView[] }>('/decks'), apiRequest<{ battles: Array<{ id: string; mode: string; status: string }> }>('/battles')]);
      setDecks(deckData.decks);
      const activeDeck = deckData.decks.find((deck) => deck.isActive) ?? deckData.decks[0];
      setDeckId(activeDeck?.id ?? '');
      const active = battleData.battles.find((entry) => entry.status === 'active' && entry.mode === 'pve');
      if (active) setBattle((await apiRequest<{ battle: BattleState }>(`/battles/${active.id}`)).battle);
    } catch (caught) { setError(caught); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadSetup(); }, [loadSetup]);

  async function start() {
    setBusy(true); setError(null);
    try { setBattle((await apiRequest<{ battle: BattleState }>('/battles/pve', { method: 'POST', body: { deckId, difficulty } })).battle); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function action(next: BattleAction) {
    if (!battle) return;
    setBusy(true); setError(null);
    try {
      const response = await apiRequest<{ battle: BattleState }>(`/battles/${battle.id}/actions`, { method: 'POST', body: { action: next } });
      setBattle(response.battle);
      if (response.battle.status === 'finished') onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user);
    } catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (battle) return <div className="page-stack"><PageTitle title="ساحة القتال" subtitle="قتال تكتيكي ضد الذكاء الاصطناعي." actions={battle.status === 'finished' ? <Button variant="secondary" onClick={() => setBattle(null)}>معركة جديدة</Button> : undefined} /><ErrorBox error={error} /><BattleView battle={battle} user={user} onAction={(next) => void action(next)} busy={busy} /></div>;
  return <div className="page-stack"><PageTitle title="ساحة القتال" subtitle="اختر فريقك ومستوى التحدي ثم ابدأ المعركة." /><ErrorBox error={error} /><Panel className="battle-setup"><div className="setup-sigil">⚔</div><Field label="الفريق"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}{deck.isActive ? ' — نشط' : ''}</option>)}</select></Field><Field label="مستوى الخصم"><select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="easy">مبتدئ</option><option value="normal">متحدٍ</option><option value="hard">محترف</option></select></Field><Button onClick={() => void start()} loading={busy} disabled={!deckId}>ابدأ المعركة</Button></Panel></div>;
}
