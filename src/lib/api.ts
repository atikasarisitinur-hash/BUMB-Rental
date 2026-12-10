import { dispatchApiRequest } from './firestoreStore.ts';

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  if (url.startsWith('/api/') && url !== '/api/health') {
    return dispatchApiRequest<T>(url, options);
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const msg =
      (data && (data.error || data.message)) ||
      `Permintaan gagal (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}
