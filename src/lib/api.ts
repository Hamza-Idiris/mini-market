import type { Auth, Product, Sale, Session, Settings, User } from './types';

const KEY = 'pos.auth';
export const getAuth = (): Auth | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const setAuth = (a: Auth | null) => (a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY));

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

async function req<T>(path: string, init: RequestInit = {}, timeout = 8000): Promise<T> {
  const a = getAuth();
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch('/api' + path, {
      ...init, signal: ctrl.signal, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(a ? { Authorization: 'Bearer ' + a.token } : {}) },
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, body.error || 'Khalad ayaa dhacay.', body.code);
    return body as T;
  } finally { clearTimeout(to); }
}

export const ping = async () => {
  try { await req('/health', {}, 3000); return true; } catch { return false; }
};
export const users = () => req<User[]>('/users');
export const login = (userId: string, pin: string) => req<Auth>('/login', { method: 'POST', body: JSON.stringify({ userId, pin }) });
export const catalog = () => req<{ settings: Settings; products: Product[] }>('/catalog');
export const session = () => req<Session>('/session');
export const closeRequest = (sessionId: string) => req<Session>('/session/close-request', { method: 'POST', body: JSON.stringify({ sessionId }) });
export const postSale = (s: Sale) => {
  const { synced, syncError, needsReview, ...payload } = s;
  void synced; void syncError; void needsReview;
  return req<{ ok: boolean; duplicate?: boolean }>('/sales', { method: 'POST', body: JSON.stringify(payload) });
};

// Wicitaanka guud ee Supervisor-ka (online kaliya).
export const call = <T>(path: string, method = 'GET', body?: unknown) =>
  req<T>(path, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Server-ka lama gaari karo. Hubi xidhiidhka shabakadda.');

// Soo dejinta faylka (tusaale backup) iyada oo la isticmaalayo token-ka.
export async function download(path: string, filename: string) {
  const a = getAuth();
  const r = await fetch('/api' + path, { headers: a ? { Authorization: 'Bearer ' + a.token } : {} });
  if (!r.ok) throw new ApiError(r.status, 'Soo dejintu way fashilantay.');
  const url = URL.createObjectURL(await r.blob());
  const el = document.createElement('a');
  el.href = url; el.download = filename;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
