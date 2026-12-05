import { useCallback, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import type { AuthResponse, PlayerPublic } from '@legendary/contracts';
import { ApiError, apiRequest } from '@legendary/client';
import Layout from './Layout';
import Overview from './pages/Overview';
import CardsManager from './pages/CardsManager';
import SkillsPage from './pages/SkillsPage';
import PlayersPage from './pages/PlayersPage';
import RewardsPage from './pages/RewardsPage';
import EventsPage from './pages/EventsPage';
import TournamentsPage from './pages/TournamentsPage';
import ConfigPage from './pages/ConfigPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import UpdatesPage from './pages/UpdatesPage';
import LogsPage from './pages/LogsPage';
import { Button, ErrorBox, Loading, Panel } from './ui';

export default function App() {
  const [user, setUser] = useState<PlayerPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
    catch (caught) { if (caught instanceof ApiError && caught.status === 401) setUser(null); else setError(caught); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <Loading label="جارٍ فتح لوحة الإدارة..." />;
  if (error) return <div className="admin-auth"><ErrorBox error={error} /><Button onClick={() => void load()}>إعادة المحاولة</Button></div>;
  if (!user) return <AdminLogin onAuth={(response) => setUser(response.user)} />;
  if (user.role !== 'admin') return <div className="admin-auth"><Panel><h2>صلاحية غير كافية</h2><p>هذا الحساب لا يملك دور مسؤول.</p><Button onClick={async () => { await apiRequest('/auth/logout', { method: 'POST', body: {} }); setUser(null); }}>تسجيل الخروج</Button></Panel></div>;
  return <Layout user={user} onUser={setUser}><Routes>
    <Route path="/" element={<Overview />} />
    <Route path="/cards" element={<CardsManager />} />
    <Route path="/monsters" element={<CardsManager fixedType="monster" />} />
    <Route path="/skills" element={<SkillsPage />} />
    <Route path="/players" element={<PlayersPage />} />
    <Route path="/rewards" element={<RewardsPage />} />
    <Route path="/events" element={<EventsPage />} />
    <Route path="/tournaments" element={<TournamentsPage />} />
    <Route path="/config" element={<ConfigPage />} />
    <Route path="/announcements" element={<AnnouncementsPage />} />
    <Route path="/updates" element={<UpdatesPage />} />
    <Route path="/logs" element={<LogsPage />} />
    <Route path="*" element={<Overview />} />
  </Routes></Layout>;
}

function AdminLogin({ onAuth }: { onAuth: (response: AuthResponse) => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(null);
    try { onAuth(await apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } })); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  return <main className="admin-auth"><Panel className="login-panel"><div className="admin-login-mark">✦</div><span className="eyebrow">لوحة الإدارة</span><h1>ليجنداري كلاش</h1><p>الدخول مخصص لمسؤولي النظام فقط.</p><form className="form-stack" onSubmit={submit}><label className="field"><span>البريد الإلكتروني</span><input type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label className="field"><span>كلمة المرور</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><ErrorBox error={error} /><Button type="submit" loading={busy}>دخول لوحة الإدارة</Button></form></Panel></main>;
}
