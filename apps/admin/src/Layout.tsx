import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import type { PlayerPublic } from '@legendary/contracts';
import { apiRequest } from '@legendary/client';
import { Button, ErrorBox } from './ui';

const NAV: Array<[string, string, string]> = [
  ['/', 'نظرة عامة', '▦'], ['/cards', 'البطاقات', '▧'], ['/monsters', 'الوحوش', '♜'], ['/skills', 'المهارات', '✦'],
  ['/players', 'اللاعبون', '♟'], ['/rewards', 'المكافآت والحزم', '◈'], ['/events', 'الأحداث', '☆'], ['/tournaments', 'البطولات', '♛'], ['/config', 'إعدادات اللعبة', '⚙'],
  ['/announcements', 'الإعلانات', '◉'], ['/updates', 'التحديثات', '≡'], ['/logs', 'السجلات', '☰'],
];
export default function Layout({ user, onUser, children }: { user: PlayerPublic; onUser: (user: PlayerPublic | null) => void; children: ReactNode }) {
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true); setError(null);
    try { await apiRequest('/auth/logout', { method: 'POST', body: {} }); onUser(null); navigate('/'); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  return <div className="admin-shell">{error ? <div className="admin-error"><ErrorBox error={error} /></div> : null}<aside className="admin-sidebar"><div className="admin-brand"><span>✦</span><div><b>ليجنداري كلاش</b><small>لوحة الإدارة</small></div></div><nav>{NAV.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => isActive ? 'active' : ''}><span>{icon}</span>{label}</NavLink>)}</nav><div className="admin-sidebar-footer"><div className="avatar">{user.displayNameAr.slice(0, 1)}</div><div><b>{user.displayNameAr}</b><small>مسؤول النظام</small></div><Button variant="ghost" loading={busy} onClick={() => void logout()}>خروج</Button></div></aside><main className="admin-main"><header className="admin-topbar"><div><span className="live-dot" /> الخادم متصل</div><span>جميع التغييرات محفوظة في Cloudflare D1</span></header><div className="admin-content">{children}</div></main></div>;
}
