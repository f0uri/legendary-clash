import { useEffect, useState } from 'react';
import { apiRequest } from '@legendary/client';
import { ErrorBox, Loading, PageTitle, Panel } from '../ui';

interface LogRow { id: number; action: string; entityType: string; entityId: string | null; actorName: string | null; createdAt: string; metadata: Record<string, unknown> }
export default function LogsPage() {
  const [logs, setLogs] = useState<LogRow[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<unknown>(null);
  useEffect(() => { void apiRequest<{ logs: LogRow[] }>('/admin/logs').then((data) => setLogs(data.logs)).catch(setError).finally(() => setLoading(false)); }, []);
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="سجلات التدقيق" subtitle="كل إجراء إداري حساس مع المستخدم والوقت والتفاصيل." /><ErrorBox error={error} /><Panel><div className="table-wrap"><table><thead><tr><th>المعرّف</th><th>الإجراء</th><th>الكيان</th><th>المسؤول</th><th>التفاصيل</th><th>الوقت</th></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td>{log.id}</td><td><b>{log.action}</b></td><td>{log.entityType}<small dir="ltr">{log.entityId}</small></td><td>{log.actorName ?? 'النظام'}</td><td><code dir="ltr">{JSON.stringify(log.metadata)}</code></td><td>{new Date(log.createdAt).toLocaleString('ar-MA')}</td></tr>)}</tbody></table></div></Panel></div>;
}
