import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorMessage } from '@legendary/client';

export function Button({ children, variant = 'primary', loading, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean }) {
  return <button className={`btn btn-${variant} ${className}`} disabled={props.disabled || loading} {...props}>{loading ? <span className="spinner" /> : null}{children}</button>;
}
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`panel ${className}`}>{children}</section>; }
export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) { return <div className="page-title"><div><h1>{title}</h1>{subtitle ? <p>{subtitle}</p> : null}</div>{actions ? <div className="page-actions">{actions}</div> : null}</div>; }
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) { return <label className="field"><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>; }
export function ErrorBox({ error }: { error: unknown }) { return error ? <div className="alert alert-error" role="alert">{errorMessage(error)}</div> : null; }
export function SuccessBox({ children }: { children: ReactNode }) { return <div className="alert alert-success" role="status">{children}</div>; }
export function Loading({ label = 'جارٍ التحميل...' }: { label?: string }) { return <div className="loading"><span className="spinner large" /><span>{label}</span></div>; }
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="إغلاق">×</button></div>{children}</div></div>; }
export function StatusPill({ active, activeText = 'منشور', inactiveText = 'مسودة' }: { active: boolean; activeText?: string; inactiveText?: string }) { return <span className={`status-pill ${active ? 'active' : ''}`}>{active ? activeText : inactiveText}</span>; }
