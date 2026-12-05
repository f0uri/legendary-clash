import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TournamentView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function TournamentsPage() {
  const [tournaments, setTournaments] = useState<TournamentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [form, setForm] = useState({ nameAr: '', descriptionAr: '', size: 4 as 4 | 8, rewardCoins: 300, rewardGems: 5, rewardXp: 120 });
  const load = useCallback(async () => { setLoading(true); try { setTournaments((await apiRequest<{ tournaments: TournamentView[] }>('/admin/tournaments')).tournaments); } catch (caught) { setError(caught); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null);
    try { await apiRequest('/admin/tournaments', { method: 'POST', body: form }); setForm({ nameAr: '', descriptionAr: '', size: 4, rewardCoins: 300, rewardGems: 5, rewardXp: 120 }); await load(); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="إدارة البطولات" subtitle="إنشاء بطولات إقصائية بأربعة أو ثمانية مشاركين." /><ErrorBox error={error} /><div className="admin-two-columns"><Panel><h2>بطولة جديدة</h2><form className="form-stack" onSubmit={submit}><Field label="الاسم العربي"><input value={form.nameAr} onChange={(event) => setForm({ ...form, nameAr: event.target.value })} required /></Field><Field label="الوصف"><textarea value={form.descriptionAr} onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })} required rows={3} /></Field><Field label="عدد المشاركين"><select value={form.size} onChange={(event) => setForm({ ...form, size: Number(event.target.value) as 4 | 8 })}><option value={4}>4</option><option value={8}>8</option></select></Field><div className="form-grid three"><Field label="عملات البطل"><input type="number" min={0} value={form.rewardCoins} onChange={(event) => setForm({ ...form, rewardCoins: Number(event.target.value) })} /></Field><Field label="جواهر البطل"><input type="number" min={0} value={form.rewardGems} onChange={(event) => setForm({ ...form, rewardGems: Number(event.target.value) })} /></Field><Field label="خبرة البطل"><input type="number" min={0} value={form.rewardXp} onChange={(event) => setForm({ ...form, rewardXp: Number(event.target.value) })} /></Field></div><Button type="submit" loading={busy}>إنشاء البطولة</Button></form></Panel><Panel><h2>البطولات</h2><div className="admin-card-list">{tournaments.map((tournament) => <div key={tournament.id}><div><b>{tournament.nameAr}</b><p>{tournament.descriptionAr}</p><small>{formatNumber(tournament.participantCount)} / {formatNumber(tournament.size)} · {tournament.status === 'open' ? 'مفتوحة' : tournament.status === 'active' ? 'جارية' : 'منتهية'}</small></div></div>)}</div></Panel></div></div>;
}
