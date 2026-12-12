import { auth } from './firebase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const PUBLIC_API_PATHS = new Set(['/api/health', '/api/config/public', '/api/config/status']);
const PUBLIC_API_PREFIXES = ['/api/market-stream/'];

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const requestPath = new URL(path, window.location.origin).pathname;

  const isPublicPath =
    PUBLIC_API_PATHS.has(requestPath) ||
    PUBLIC_API_PREFIXES.some((prefix) => requestPath.startsWith(prefix));
  if (requestPath.startsWith('/api/') && !isPublicPath) {
    const user = auth.currentUser;
    if (user) {
      headers.set('Authorization', `Bearer ${await user.getIdToken()}`);
    } else {
      headers.delete('Authorization');
    }
  }

  const url = API_BASE_URL ? new URL(path, `${API_BASE_URL}/`).toString() : path;
  return fetch(url, { ...init, headers });
}

export async function responseError(response: Response, fallback: string): Promise<Error> {
  let message = fallback;
  try {
    const payload: unknown = await response.json();
    if (
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof payload.error === 'string'
    ) {
      message = payload.error;
    }
  } catch {
    const text = await response.text().catch(() => '');
    if (text) message = text;
  }
  return new Error(message);
}
