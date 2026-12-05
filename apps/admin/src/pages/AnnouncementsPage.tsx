import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel, StatusPill } from '../ui';

interface Announcement { id: string; title_ar: string; body_ar: string; is_published: number; created_at: string }
export default function AnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [form, setForm] = useState({ titleAr: '', bodyAr: '', isPublished: false });
  const load = useCallback(async () => { setLoading(true); try { setItems((await apiRequest<{ announcements: Announcement[] }>('/admin/announcements')).announcements); } catch (caught) { setError(caught); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(null); try { await apiRequest('/admin/announcements', { method: 'POST', body: form }); setForm({ titleAr: '', bodyAr: '', isPublished: false }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  async function toggle(item: Announcement) { setBusy(true); try { await apiRequest(`/admin/announcements/${item.id}`, { method: 'PATCH', body: { isPublished: !item.is_published } }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="الإعلانات" subtitle="أخبار تظهر للاعبين داخل الواجهة." /><ErrorBox error={error} /><div className="admin-two-columns"><Panel><h2>إعلان جديد</h2><form className="form-stack" onSubmit={submit}><Field label="العنوان"><input value={form.titleAr} onChange={(event) => setForm({ ...form, titleAr: event.target.value })} required minLength={2} /></Field><Field label="النص"><textarea value={form.bodyAr} onChange={(event) => setForm({ ...form, bodyAr: event.target.value })} required minLength={2} rows={6} /></Field><label className="checkbox-field"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} /> نشر فوري</label><Button type="submit" loading={busy}>حفظ الإعلان</Button></form></Panel><Panel><h2>الإعلانات</h2><div className="admin-card-list">{items.map((item) => <div key={item.id}><div><b>{item.title_ar}</b><p>{item.body_ar}</p><StatusPill active={Boolean(item.is_published)} activeText="منشور" inactiveText="مسودة" /></div><Button variant="secondary" loading={busy} onClick={() => void toggle(item)}>{item.is_published ? 'إلغاء النشر' : 'نشر'}</Button></div>)}</div></Panel></div></div>;
}
