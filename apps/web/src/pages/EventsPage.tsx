import { useCallback, useEffect, useState } from 'react';
import type { EventRewardView, PlayerPublic } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Loading, PageTitle, Panel, Progress, SuccessBox } from '../ui';

export default function EventsPage({ onUser }: { onUser: (user: PlayerPublic) => void }) {
  const [rewards, setRewards] = useState<EventRewardView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => { setRewards((await apiRequest<{ rewards: EventRewardView[] }>('/events/rewards')).rewards); }, []);
  useEffect(() => { void load().catch(setError).finally(() => setLoading(false)); }, [load]);
  async function claim(reward: EventRewardView) {
    setBusy(reward.id); setError(null); setMessage('');
    try { await apiRequest(`/events/rewards/${reward.id}/claim`, { method: 'POST', body: {} }); await load(); onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); setMessage('تمت إضافة مكافأة الحدث.'); }
    catch (caught) { setError(caught); } finally { setBusy(''); }
  }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="الأحداث التنافسية" subtitle="تقدّم في Ranked والبطولات واطلب مكافآت الحدث." /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}<div className="mission-grid">{rewards.map((reward) => <Panel key={reward.id} className="event-reward-card"><span className="eyebrow">{reward.eventNameAr}</span><h2>{reward.nameAr}</h2><p>الهدف: {formatNumber(reward.goal)} — التقدم الحالي: {formatNumber(reward.progress)}</p><Progress value={reward.progress} max={reward.goal} tone="green" /><div className="stage-rewards"><span>◉ {formatNumber(reward.rewardCoins)}</span><span>♦ {formatNumber(reward.rewardGems)}</span><span>✦ {formatNumber(reward.rewardXp)} خبرة</span></div><Button loading={busy === reward.id} disabled={!reward.completed || reward.claimed} onClick={() => void claim(reward)}>{reward.claimed ? 'تم الاستلام' : reward.completed ? 'استلام المكافأة' : 'قيد التقدم'}</Button></Panel>)}</div>{rewards.length === 0 ? <Panel>لا توجد مكافآت أحداث نشطة حاليًا.</Panel> : null}</div>;
}
