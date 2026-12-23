import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

let accessToken: string | null = null;
export const setAccessToken = (t: string | null): void => {
  accessToken = t;
};

let refreshing: Promise<boolean> | null = null;
/** Single-flight refresh using the httpOnly cookie. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!r.ok) return false;
      accessToken = ((await r.json()) as { accessToken: string }).accessToken;
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

interface Opts { method?: string; json?: unknown; form?: FormData }

async function send(path: string, o: Opts): Promise<Response> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let body: BodyInit | undefined;
  if (o.form) body = o.form;
  else if (o.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(o.json);
  }
  return fetch(`/api${path}`, { method: o.method ?? (body ? 'POST' : 'GET'), headers, body, credentials: 'include' });
}

async function request(path: string, o: Opts): Promise<Response> {
  let res = await send(path, o);
  if (res.status === 401 && !path.startsWith('/auth/') && (await refreshSession())) res = await send(path, o);
  return res;
}

async function fail(res: Response): Promise<never> {
  const b = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null;
  throw new ApiError(res.status, b?.error?.code ?? 'ERROR', b?.error?.message ?? `Request failed (${res.status})`, b?.error?.details);
}

export async function api<T>(path: string, o: Opts = {}): Promise<T> {
  const res = await request(path, o);
  if (!res.ok) await fail(res);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function fetchBlob(path: string): Promise<Blob> {
  const res = await request(path, {});
  if (!res.ok) await fail(res);
  return res.blob();
}

export async function download(path: string): Promise<void> {
  const res = await request(path, {});
  if (!res.ok) await fail(res);
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

<<<<<<< HEAD
=======
/** Multipart upload with progress (fetch cannot report upload progress). */
export function upload<T>(path: string, form: FormData, onProgress: (pct: number) => void): Promise<T> {
  const attempt = (): Promise<{ status: number; body: unknown }> =>
    new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `/api${path}`);
      if (accessToken) x.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      x.withCredentials = true;
      x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      x.onload = () => {
        let body: unknown = null;
        try { body = JSON.parse(x.responseText); } catch { /* non-JSON error page */ }
        resolve({ status: x.status, body });
      };
      x.onerror = () => reject(new ApiError(0, 'NETWORK', 'Network error. Check your connection and retry.'));
      x.send(form);
    });
  return (async () => {
    let r = await attempt();
    if (r.status === 401 && (await refreshSession())) r = await attempt();
    if (r.status < 200 || r.status >= 300) {
      const e = (r.body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
      throw new ApiError(r.status, e?.code ?? 'ERROR', e?.message ?? `Upload failed (${r.status})`, e?.details);
    }
    return r.body as T;
  })();
}

>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
export const qs = (o: Record<string, string | number | undefined | null>): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export function useFetch<T>(path: string | null): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let live = true;
    setLoading(true);
    api<T>(path)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Request failed'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, tick]);
  return { data, error, loading, reload: useCallback(() => setTick((t) => t + 1), []) };
}
