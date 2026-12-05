import { useState, type FormEvent } from 'react';
import type { AuthResponse } from '@legendary/contracts';
import { apiRequest } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, Panel } from './ui';

export default function AuthPage({ onAuth }: { onAuth: (response: AuthResponse) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayNameAr, setDisplayNameAr] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<AuthResponse>(`/auth/${mode}`, {
        method: 'POST', body: mode === 'register' ? { email, password, displayNameAr } : { email, password },
      });
      onAuth(response);
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-page">
    <div className="auth-brand"><div className="brand-mark">✦</div><div><span>LEGENDARY CLASH</span><h1>ليجنداري كلاش</h1></div></div>
    <Panel className="auth-panel">
      <div className="auth-tabs"><button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>تسجيل الدخول</button><button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>حساب جديد</button></div>
      <h2>{mode === 'login' ? 'عد إلى ساحة التحدي' : 'ابدأ رحلتك الأسطورية'}</h2>
      <p className="muted">{mode === 'login' ? 'أدخل بياناتك لمتابعة مغامرتك.' : 'ستحصل على فريق بداية من ثلاثة وحوش وبطاقات دعم.'}</p>
      <form onSubmit={submit} className="form-stack">
        {mode === 'register' ? <Field label="اسم المتحدي"><input value={displayNameAr} onChange={(event) => setDisplayNameAr(event.target.value)} minLength={2} maxLength={30} required placeholder="اسمك داخل اللعبة" /></Field> : null}
        <Field label="البريد الإلكتروني"><input type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" placeholder="name@example.com" /></Field>
        <Field label="كلمة المرور" hint="10 أحرف على الأقل"><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={128} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
        <ErrorBox error={error} />
        <Button type="submit" loading={loading}>{mode === 'login' ? 'دخول الساحة' : 'إنشاء الحساب'}</Button>
      </form>
    </Panel>
    <p className="auth-footnote">كل نتائج القتال والمكافآت محسوبة ومتحقق منها على الخادم.</p>
  </main>;
}

export function AuthLoading() { return <main className="auth-page"><Loading label="جارٍ استعادة الجلسة..." /></main>; }
