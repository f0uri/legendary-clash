import { useEffect, useState } from 'react';
import type { PlayerPublic } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { ErrorBox, Loading, PageTitle, Panel } from '../ui';

interface BattleHistory { id: string; mode: string; status: string; currentTurn: number; winnerId: string | null; createdAt: string; finishedAt: string | null }
export default function HistoryPage({ user }: { user: PlayerPublic }) {
  const [battles, setBattles] = useState<BattleHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { void apiRequest<{ battles: BattleHistory[] }>('/battles').then((data) => setBattles(data.battles)).catch(setError).finally(() => setLoading(false)); }, []);
  if (loading) return <Loading />;
  const modeNames: Record<string, string> = { pve: 'تحدي الذكاء الاصطناعي', pvp: 'قتال مباشر', ranked: 'قتال مصنّف' };
  return <div className="page-stack"><PageTitle title="سجل المعارك" subtitle="آخر 50 معركة في حسابك." /><ErrorBox error={error} /><Panel><div className="table-wrap"><table><thead><tr><th>النمط</th><th>الحالة</th><th>النتيجة</th><th>الأدوار</th><th>التاريخ</th></tr></thead><tbody>{battles.map((battle) => <tr key={battle.id}><td>{modeNames[battle.mode] ?? battle.mode}</td><td>{battle.status === 'finished' ? 'مكتملة' : 'نشطة'}</td><td>{battle.winnerId ? battle.winnerId === user.id ? 'فوز' : 'خسارة' : '—'}</td><td>{formatNumber(battle.currentTurn)}</td><td>{new Date(battle.createdAt).toLocaleString('ar-MA')}</td></tr>)}</tbody></table>{battles.length === 0 ? <p className="muted">لم تخض أي معركة بعد.</p> : null}</div></Panel></div>;
}
