import type { ApiErrorBody } from '@legendary/contracts';

const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const API_ORIGIN = configuredBase;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    messageAr: string,
    public readonly details?: unknown,
  ) {
    super(messageAr);
    this.name = 'ApiError';
  }
}

export function apiUrl(path: string): string {
  return `${API_ORIGIN}/api/v1${path}`;
}

export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${API_ORIGIN}${path}`;
}

function csrfToken(): string {
  return document.cookie.split('; ').find((entry) => entry.startsWith('lc_csrf='))?.slice('lc_csrf='.length) ?? '';
}

export async function apiRequest<T>(path: string, options: { method?: string; body?: unknown; formData?: FormData } = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD'].includes(method)) headers['X-CSRF-Token'] = csrfToken();
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers,
      credentials: 'include',
      body: options.formData ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'تعذر الاتصال بالخادم. تحقق من الاتصال وحاول مجددًا.');
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  const data = text ? JSON.parse(text) as unknown : undefined;
  if (!response.ok) {
    const body = data as ApiErrorBody | undefined;
    throw new ApiError(response.status, body?.error.code ?? 'REQUEST_FAILED', body?.error.messageAr ?? 'تعذر تنفيذ الطلب.', body?.error.details);
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'حدث خطأ غير متوقع.';
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ar-MA').format(value);
}
