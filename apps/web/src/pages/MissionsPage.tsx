import { useEffect, useState } from 'react';
import type { PlayerPublic, ProgressView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Loading, PageTitle, Panel, Progress, SuccessBox } from '../ui';

export default function MissionsPage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [progress, setProgress] = useState<ProgressView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  async function load() { setProgress(await apiRequest<ProgressView>('/progress')); }
  useEffect(() => { void load().catch(setError).finally(() => setLoading(false)); }, []);
  async function claim(id: string) {
    setBusy(id); setError(null); setMessage('');
    try { await apiRequest(`/missions/${id}/claim`, { method: 'POST', body: {} }); await load(); onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); setMessage('تمت إضافة مكافأة المهمة.'); }
    catch (caught) { setError(caught); } finally { setBusy(''); }
  }
  async function daily() {
    setBusy('daily'); setError(null); setMessage('');
    try { await apiRequest('/daily/claim', { method: 'POST', body: {} }); await load(); onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); setMessage('تم استلام المكافأة اليومية.'); }
    catch (caught) { setError(caught); } finally { setBusy(''); }
  }
  if (loading || !progress) return <Loading />;
  return <div className="page-stack"><PageTitle title="المهام والإنجازات" subtitle="تقدّم في رحلتك واحصل على مكافآت إضافية." /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    <Panel className="daily-wide"><div><span className="eyebrow">المكافأة اليومية</span><h2>عد غدًا لمكافأة أكبر</h2><p>السلسلة الحالية: {formatNumber(progress.streak)} أيام.</p></div><Button onClick={() => void daily()} loading={busy === 'daily'} disabled={!progress.dailyAvailable}>{progress.dailyAvailable ? 'استلام المكافأة' : 'تم الاستلام اليوم'}</Button></Panel>
    <div className="mission-grid">{progress.missions.map((mission) => <Panel key={mission.id} className={mission.claimed ? 'mission-claimed' : ''}><div className="mission-icon">☆</div><h3>{mission.nameAr}</h3><p>{mission.descriptionAr}</p><Progress value={mission.progress} max={mission.goal} tone="green" /><div className="row-between"><span>{formatNumber(mission.progress)} / {formatNumber(mission.goal)}</span><span>◉ {formatNumber(mission.rewardCoins)} · ♦ {formatNumber(mission.rewardGems)}</span></div><Button loading={busy === mission.id} disabled={!mission.completed || mission.claimed} onClick={() => void claim(mission.id)}>{mission.claimed ? 'تم الاستلام' : mission.completed ? 'استلام المكافأة' : 'قيد التقدم'}</Button></Panel>)}</div>
    <Panel><div className="panel-heading"><div><h2>الإنجازات</h2><p>إنجازات دائمة تكافئ تقدمك.</p></div></div><div className="achievement-grid">{progress.achievements.map((achievement) => <div key={achievement.id} className={`achievement ${achievement.unlocked ? 'unlocked' : ''}`}><span>{achievement.unlocked ? '★' : '☆'}</span><div><b>{achievement.nameAr}</b><p>{achievement.descriptionAr}</p></div><small>{achievement.unlocked ? 'مكتمل' : 'مغلق'}</small></div>)}</div></Panel>
  </div>;
}
