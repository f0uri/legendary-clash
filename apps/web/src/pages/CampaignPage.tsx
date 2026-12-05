import { useCallback, useEffect, useState } from 'react';
import type { BattleAction, BattleState, CampaignStageView, DeckView, PlayerPublic } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import BattleView from '../BattleView';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function CampaignPage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [stages, setStages] = useState<CampaignStageView[]>([]);
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [stageData, deckData] = await Promise.all([apiRequest<{ stages: CampaignStageView[] }>('/campaign/stages'), apiRequest<{ decks: DeckView[] }>('/decks')]);
      setStages(stageData.stages); setDecks(deckData.decks); setDeckId((deckData.decks.find((deck) => deck.isActive) ?? deckData.decks[0])?.id ?? '');
    } catch (caught) { setError(caught); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function start(stageId: string) {
    setBusy(true); setError(null);
    try { setBattle((await apiRequest<{ battle: BattleState }>(`/campaign/stages/${stageId}/start`, { method: 'POST', body: { deckId } })).battle); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function action(next: BattleAction) {
    if (!battle) return;
    setBusy(true); setError(null);
    try {
      const response = await apiRequest<{ battle: BattleState }>(`/battles/${battle.id}/actions`, { method: 'POST', body: { action: next } });
      setBattle(response.battle);
      if (response.battle.status === 'finished') { await load(); onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
    } catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (battle) return <div className="page-stack"><PageTitle title="الحملة" subtitle="تقدّم في المراحل واجمع النجوم والمكافآت." actions={<Button variant="secondary" onClick={() => setBattle(null)}>عودة للمراحل</Button>} /><ErrorBox error={error} /><BattleView battle={battle} user={user} onAction={(next) => void action(next)} busy={busy} /></div>;
  return <div className="page-stack"><PageTitle title="الحملة" subtitle="ست مراحل متصاعدة، والنجوم تعتمد على السرعة وبقاء الفريق." /><ErrorBox error={error} /><Panel><Field label="الفريق المستخدم"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}</option>)}</select></Field></Panel><div className="campaign-grid">{stages.map((stage) => <Panel key={stage.id} className={`campaign-stage ${stage.unlocked ? '' : 'locked'} ${stage.completed ? 'completed' : ''}`}><div className="stage-ordinal">{formatNumber(stage.ordinal)}</div><div className="stage-stars">{'★'.repeat(stage.stars)}{'☆'.repeat(3 - stage.stars)}</div><h2>{stage.nameAr}</h2><p>{stage.descriptionAr}</p><div className="stage-rewards"><span>◉ {formatNumber(stage.rewardCoins)}</span><span>♦ {formatNumber(stage.rewardGems)}</span><span>✦ {formatNumber(stage.rewardXp)} خبرة</span></div><Button onClick={() => void start(stage.id)} loading={busy} disabled={!stage.unlocked || !deckId}>{stage.completed ? 'إعادة المرحلة' : stage.unlocked ? 'ابدأ المرحلة' : 'مقفلة'}</Button></Panel>)}</div></div>;
}
