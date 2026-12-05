import type { D1Database, D1PreparedStatement, D1Result } from '@cloudflare/workers-types';

export type SqlValue = string | number | null;

export async function one<T>(db: D1Database, sql: string, ...values: SqlValue[]): Promise<T | null> {
  return db.prepare(sql).bind(...values).first<T>();
}

export async function all<T>(db: D1Database, sql: string, ...values: SqlValue[]): Promise<T[]> {
  const result = await db.prepare(sql).bind(...values).all<T>();
  return result.results;
}

export async function run(db: D1Database, sql: string, ...values: SqlValue[]): Promise<D1Result> {
  return db.prepare(sql).bind(...values).run();
}

export function statement(db: D1Database, sql: string, ...values: SqlValue[]): D1PreparedStatement {
  return db.prepare(sql).bind(...values);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function utcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function randomId(prefix = ''): string {
  return `${prefix}${crypto.randomUUID()}`;
}

export function randomToken(bytes = 32): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = '';
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

export async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
