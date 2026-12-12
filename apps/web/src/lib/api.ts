import type {
  AuthUser,
  BirdDetail,
  BirdSummary,
  Paginated,
  PedigreeNode,
  PedigreeResponse,
  GeneticsResult,
} from '@avigen/shared';
export type {
  AuthUser,
  BirdDetail,
  BirdSummary,
  Paginated,
  PedigreeNode,
  PedigreeResponse,
  GeneticsResult,
};
// Use Vite's same-origin /api proxy by default; set VITE_API_URL for independently hosted frontends.
export const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/api${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      'Cannot connect to the AVIGEN API. Make sure the server and database are running.',
    );
  }
  const json = await res.json().catch(() => ({ error: 'Unexpected server response.' }));
  if (!res.ok) throw new ApiError(res.status, json.error || 'Request failed');
  return json as T;
}
export const get = <T>(path: string) => request<T>(path);
export const post = <T>(path: string, data: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(data) });
export const patch = <T>(path: string, data: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
export const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });
export const photoUrl = (id: string) => `${API}/api/media/${id}`;
/** The largest photo the server accepts (hosting limits a request to 4.5 MB). */
export const MAX_PHOTO_MB = 4;
/** Uploads a bird's photos one per request, so each stays under the hosting limit. */
export async function uploadBirdPhotos(birdId: string, files: Iterable<File>) {
  const list = Array.from(files);
  const big = list.find((f) => f.size > MAX_PHOTO_MB * 1024 * 1024);
  if (big) throw new ApiError(413, `“${big.name}” is larger than ${MAX_PHOTO_MB} MB.`);
  for (const file of list) {
    const body = new FormData();
    body.append('images', file);
    await request(`/media/birds/${birdId}`, { method: 'POST', body });
  }
}
export function params(obj: Record<string, string | number | boolean | undefined>) {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== false) p.set(k, String(v));
  });
  return p.toString();
}
