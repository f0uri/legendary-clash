import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorMessage } from '@legendary/client';

export function Button({ children, variant = 'primary', loading, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean }) {
  return <button className={`btn btn-${variant} ${className}`} disabled={props.disabled || loading} {...props}>{loading ? <span className="spinner" /> : null}{children}</button>;
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1>{subtitle ? <p>{subtitle}</p> : null}</div>{actions ? <div className="page-actions">{actions}</div> : null}</div>;
}

export function Progress({ value, max, tone = 'gold' }: { value: number; max: number; tone?: 'gold' | 'red' | 'green' | 'blue' }) {
  const percentage = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return <div className={`progress progress-${tone}`} role="progressbar" aria-valuenow={value} aria-valuemax={max}><span style={{ width: `${percentage}%` }} /></div>;
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="alert alert-error" role="alert">{errorMessage(error)}</div>;
}

export function SuccessBox({ children }: { children: ReactNode }) {
  return <div className="alert alert-success" role="status">{children}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-sigil">✦</div><h3>{title}</h3>{description ? <p>{description}</p> : null}{action}</div>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="إغلاق">×</button></div>{children}</div></div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>;
}

export function Loading({ label = 'جارٍ التحميل...' }: { label?: string }) {
  return <div className="loading"><span className="spinner large" /><span>{label}</span></div>;
}
