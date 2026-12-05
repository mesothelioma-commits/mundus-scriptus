/**
 * Typed client for the local API. In the desktop app the preload script provides the
 * server address and session token; in the future web version the API is same-origin.
 */
export interface DesktopBridge {
  pickFolder(opts?: { title?: string; defaultPath?: string }): Promise<string | null>;
  reveal(target: string): Promise<void>;
  exportPdf(opts: { bookId: string; title: string; query: string }): Promise<string | null>;
  printReady(): void;
}

/** Version details the desktop app reports for the About dialog. */
export interface AboutInfo {
  version: string;
  electron?: string;
  chrome?: string;
  node?: string;
  dataDir?: string;
  worldsDir?: string;
}

interface WbBridge {
  apiBase: string;
  token: string;
  about?: AboutInfo;
  desktop?: DesktopBridge;
}

declare global {
  interface Window {
    wb?: WbBridge;
  }
}

const bridge: WbBridge = window.wb ?? { apiBase: '', token: '' };

/** Native helpers, when running in the desktop app. */
export const desktop: DesktopBridge | undefined = bridge.desktop;

/** The app's version and the parts it is built on, when the desktop app reports them. */
export const about: AboutInfo | undefined = bridge.about;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${bridge.apiBase}/api${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(bridge.token ? { authorization: `Bearer ${bridge.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'Cannot reach the local server. Restart the app.');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error ?? 'error',
      data?.message ?? `Request failed (${res.status})`,
    );
  }
  return data as T;
}

/** Fetch a file from the API and hand it to the browser as a download (a Save dialog in the app). */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${bridge.apiBase}/api${path}`, { headers: authHeader() });
  } catch {
    throw new ApiError(0, 'offline', 'Cannot reach the local server. Restart the app.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      data?.error ?? 'error',
      data?.message ?? `Export failed (${res.status})`,
    );
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const star = disposition.match(/filename\*=UTF-8''([^;]+)/);
  const plain = disposition.match(/filename="([^"]+)"/);
  const name = star ? decodeURIComponent(star[1]!) : (plain?.[1] ?? fallbackName);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Upload raw bytes (a world archive). */
export async function uploadArchive<T>(path: string, file: File): Promise<T> {
  const res = await fetch(`${bridge.apiBase}/api${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/zip', ...authHeader() },
    body: file,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      res.status,
      data?.error ?? 'error',
      data?.message ?? `Import failed (${res.status})`,
    );
  return data as T;
}

function authHeader(): Record<string, string> {
  return bridge.token ? { authorization: `Bearer ${bridge.token}` } : {};
}

/** URL for a world image. <img> can't send headers, so the token rides in the query string. */
export function assetUrl(name: string | null | undefined): string | null {
  if (!name) return null;
  return `${bridge.apiBase}/api/assets/${encodeURIComponent(name)}?t=${encodeURIComponent(bridge.token)}`;
}

/** Read an image file, optionally scaling it down, and store it in the world. */
/**
 * Store an image in the world. `maxSize` scales large pictures down; `as` re-encodes them
 * (covers are JPEG, which every e-reader and Word accept).
 */
export async function uploadImage(
  file: File,
  maxSize?: number,
  as?: 'image/jpeg',
): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
    throw new ApiError(400, 'invalid', 'Use a PNG, JPEG, WebP or GIF image');
  }
  let dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new ApiError(0, 'read', 'Could not read that file'));
    reader.readAsDataURL(file);
  });
  if (maxSize && file.type !== 'image/gif') {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new ApiError(0, 'read', 'That image could not be opened'));
      i.src = dataUrl;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    if (scale < 1 || (as && file.type !== as)) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const g = canvas.getContext('2d')!;
      if (as === 'image/jpeg') {
        // JPEG has no transparency: put the picture on white, as it would be printed.
        g.fillStyle = 'white';
        g.fillRect(0, 0, canvas.width, canvas.height);
      }
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      dataUrl = canvas.toDataURL(as ?? 'image/webp', 0.9);
    }
  }
  const res = await api<{ name: string }>('/assets', { method: 'POST', body: { dataUrl } });
  return res.name;
}

export const get = <T>(path: string) => api<T>(path);
export const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body });
export const put = <T>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });
