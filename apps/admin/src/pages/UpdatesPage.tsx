import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

interface UpdateRow { id: string; version: string; title_ar: string; notes_ar: string; published_at: string }
export default function UpdatesPage() {
  const [updates, setUpdates] = useState<UpdateRow[]>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [form, setForm] = useState({ version: '', titleAr: '', notesAr: '' });
  const load = useCallback(async () => { setLoading(true); try { setUpdates((await apiRequest<{ updates: UpdateRow[] }>('/admin/updates')).updates); } catch (caught) { setError(caught); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(null); try { await apiRequest('/admin/updates', { method: 'POST', body: form }); setForm({ version: '', titleAr: '', notesAr: '' }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="التحديثات" subtitle="سجل إصدارات اللعبة وملاحظات التحديث." /><ErrorBox error={error} /><div className="admin-two-columns"><Panel><h2>تحديث جديد</h2><form className="form-stack" onSubmit={submit}><Field label="رقم الإصدار"><input dir="ltr" value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} required pattern="[0-9]+\.[0-9]+\.[0-9]+" placeholder="0.2.0" /></Field><Field label="العنوان"><input value={form.titleAr} onChange={(event) => setForm({ ...form, titleAr: event.target.value })} required /></Field><Field label="الملاحظات"><textarea value={form.notesAr} onChange={(event) => setForm({ ...form, notesAr: event.target.value })} required rows={6} /></Field><Button type="submit" loading={busy}>نشر التحديث</Button></form></Panel><Panel><h2>سجل الإصدارات</h2><div className="admin-card-list">{updates.map((update) => <div key={update.id}><div><b>الإصدار {update.version} — {update.title_ar}</b><p>{update.notes_ar}</p><small>{new Date(update.published_at).toLocaleDateString('ar-MA')}</small></div></div>)}</div></Panel></div></div>;
}
