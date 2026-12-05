import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel, SuccessBox } from '../ui';

interface Friend { id: string; status: 'pending' | 'accepted'; userId: string; displayNameAr: string; level: number; pvpRating: number; direction: 'incoming' | 'outgoing' }
export default function FriendsPage() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  async function load() { setFriends((await apiRequest<{ friends: Friend[] }>('/friends')).friends); }
  useEffect(() => { void load().catch(setError).finally(() => setLoading(false)); }, []);
  async function send(event: FormEvent) { event.preventDefault(); setBusy(true); setError(null); setMessage(''); try { await apiRequest('/friends/requests', { method: 'POST', body: { email } }); setEmail(''); setMessage('تم إرسال طلب الصداقة.'); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  async function respond(friend: Friend, action: 'accept' | 'reject') { setBusy(true); try { await apiRequest(`/friends/requests/${friend.id}`, { method: 'POST', body: { action } }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="الأصدقاء" subtitle="أضف أصدقاءك وشاركهم رمز غرفة القتال." /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}<Panel><form onSubmit={send} className="inline-form"><Field label="بريد صديقك"><input type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="friend@example.com" /></Field><Button type="submit" loading={busy}>إرسال طلب</Button></form></Panel><Panel><div className="panel-heading"><div><h2>قائمة الأصدقاء والطلبات</h2><p>{formatNumber(friends.length)} اتصال</p></div></div><div className="friend-list">{friends.map((friend) => <div key={friend.id} className="friend-item"><div className="avatar">{friend.displayNameAr.slice(0, 1)}</div><div><b>{friend.displayNameAr}</b><small>المستوى {formatNumber(friend.level)} · التقييم {formatNumber(friend.pvpRating)}</small></div><span className={`status-pill ${friend.status}`}>{friend.status === 'accepted' ? 'صديق' : friend.direction === 'incoming' ? 'طلب وارد' : 'طلب مرسل'}</span>{friend.status === 'pending' && friend.direction === 'incoming' ? <div><Button variant="secondary" loading={busy} onClick={() => void respond(friend, 'accept')}>قبول</Button><Button variant="ghost" loading={busy} onClick={() => void respond(friend, 'reject')}>رفض</Button></div> : null}</div>)}{friends.length === 0 ? <p className="muted">لا يوجد أصدقاء أو طلبات بعد.</p> : null}</div></Panel></div>;
}
