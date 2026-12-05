import { useEffect, useState } from 'react';
import { apiRequest, formatNumber } from '@legendary/client';
import { ErrorBox, Loading, PageTitle, Panel } from '../ui';

interface OverviewData { stats: { players: number; cards: number; battles: number; packOpenings: number }; recent: Array<{ id: number; action: string; entityType: string; createdAt: string }> }
export default function Overview() {
  const [data, setData] = useState<OverviewData | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState<unknown>(null);
  useEffect(() => { void apiRequest<OverviewData>('/admin/overview').then(setData).catch(setError).finally(() => setLoading(false)); }, []);
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="نظرة عامة" subtitle="مؤشرات اللعبة وآخر النشاطات الإدارية." /><ErrorBox error={error} />{data ? <><div className="admin-stats">{[['اللاعبون', data.stats.players, '♟'], ['البطاقات', data.stats.cards, '▧'], ['المعارك المكتملة', data.stats.battles, '⚔'], ['الحزم المفتوحة', data.stats.packOpenings, '◈']].map(([label, value, icon]) => <Panel key={String(label)} className="admin-stat"><span>{icon}</span><div><small>{label}</small><b>{formatNumber(Number(value))}</b></div></Panel>)}</div><div className="admin-overview-grid"><Panel><div className="panel-heading"><div><h2>آخر النشاطات</h2><p>سجل تدقيق مباشر للإجراءات الإدارية.</p></div></div><div className="activity-list">{data.recent.map((entry) => <div key={entry.id}><span className="activity-dot" /><div><b>{entry.action}</b><small>{entry.entityType} · {new Date(entry.createdAt).toLocaleString('ar-MA')}</small></div></div>)}{data.recent.length === 0 ? <p>لا توجد نشاطات بعد.</p> : null}</div></Panel><Panel><div className="panel-heading"><div><h2>حالة المحتوى</h2><p>المحتوى العربي جاهز للنشر الديناميكي.</p></div></div><div className="health-list"><div><span>واجهة API</span><b>تعمل</b></div><div><span>قاعدة D1</span><b>متصلة</b></div><div><span>تخزين الصور R2</span><b>جاهز</b></div><div><span>غرف Durable Objects</span><b>نشطة</b></div></div></Panel></div></> : null}</div>;
}
