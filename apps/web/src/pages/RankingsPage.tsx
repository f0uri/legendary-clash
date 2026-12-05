import { useEffect, useState } from 'react';
import { apiRequest, formatNumber } from '@legendary/client';
import { ErrorBox, Loading, PageTitle, Panel } from '../ui';

interface Ranking { id: string; displayNameAr: string; level: number; rating: number; wins: number; losses: number }
export default function RankingsPage() {
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { void apiRequest<{ rankings: Ranking[] }>('/rankings').then((data) => setRankings(data.rankings)).catch(setError).finally(() => setLoading(false)); }, []);
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="لوحة الترتيب" subtitle="أفضل المتحدين في موسم التأسيس." /><ErrorBox error={error} /><Panel><div className="table-wrap"><table><thead><tr><th>المركز</th><th>اللاعب</th><th>المستوى</th><th>التقييم</th><th>فوز / خسارة</th></tr></thead><tbody>{rankings.map((entry, index) => <tr key={entry.id}><td><span className={`rank rank-${index + 1}`}>{formatNumber(index + 1)}</span></td><td><b>{entry.displayNameAr}</b></td><td>{formatNumber(entry.level)}</td><td><b>{formatNumber(entry.rating)}</b></td><td>{formatNumber(entry.wins)} / {formatNumber(entry.losses)}</td></tr>)}</tbody></table>{rankings.length === 0 ? <p className="muted">لا توجد بيانات ترتيب بعد.</p> : null}</div></Panel></div>;
}
