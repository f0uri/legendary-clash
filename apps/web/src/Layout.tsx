import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import type { PlayerPublic } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox } from './ui';

const NAV = [
  { to: '/', label: 'الرئيسية', icon: '⌂', end: true },
  { to: '/collection', label: 'مجموعتي', icon: '▧' },
  { to: '/decks', label: 'بناء الفريق', icon: '♜' },
  { to: '/battle', label: 'ساحة القتال', icon: '⚔' },
  { to: '/pvp', label: 'القتال المباشر', icon: '♟' },
  { to: '/ranked', label: 'القتال المصنف', icon: '♜' },
  { to: '/campaign', label: 'الحملة', icon: '⚑' },
  { to: '/tournaments', label: 'البطولات', icon: '♛' },
  { to: '/training', label: 'التدريب', icon: '✧' },
  { to: '/events', label: 'الأحداث', icon: '◇' },
  { to: '/shop', label: 'الحزم والمتجر', icon: '◈' },
  { to: '/missions', label: 'المهام والإنجازات', icon: '☆' },
  { to: '/friends', label: 'الأصدقاء', icon: '♡' },
  { to: '/rankings', label: 'الترتيب', icon: '🏆' },
  { to: '/history', label: 'سجل المعارك', icon: '≡' },
];

export default function Layout({ user, onUser, children }: { user: PlayerPublic; onUser: (user: PlayerPublic | null) => void; children: ReactNode }) {
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState<unknown>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  async function logout() {
    setLoggingOut(true); setLogoutError(null);
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {} });
      onUser(null);
      navigate('/');
    } catch (caught) { setLogoutError(caught); } finally { setLoggingOut(false); }
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <NavLink to="/" className="sidebar-brand"><span className="brand-mark small">✦</span><div><b>ليجنداري كلاش</b><small>ساحة الأبطال</small></div></NavLink>
      <nav>{NAV.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => isActive ? 'active' : ''}><span className="nav-icon">{item.icon}</span>{item.label}</NavLink>)}</nav>
      <div className="sidebar-footer"><span>الإصدار التأسيسي ٠٫١٫٠</span><small>الخادم الرسمي للقتال</small></div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        {logoutError ? <ErrorBox error={logoutError} /> : null}
        <div className="topbar-resources"><span title="العملات">◉ <b>{formatNumber(user.coins)}</b></span><span title="الجواهر">♦ <b>{formatNumber(user.gems)}</b></span><span title="التقييم">♜ <b>{formatNumber(user.pvpRating)}</b></span></div>
        <div className="topbar-player"><div className="avatar">{user.displayNameAr.slice(0, 1)}</div><div><b>{user.displayNameAr}</b><small>المستوى {formatNumber(user.level)}</small></div><Button variant="ghost" onClick={() => void logout()} loading={loggingOut}>خروج</Button></div>
      </header>
      <main className="content">{children}</main>
    </div>
  </div>;
}
