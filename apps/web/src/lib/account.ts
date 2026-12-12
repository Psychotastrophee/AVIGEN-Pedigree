import { API, request, type AuthUser } from './api';

export type AccountStats = {
  birds: number;
  published: number;
  pending: number;
  collections: number;
  pairs: number;
  simulations: number;
  requests: number;
};

export type AccountSession = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
};

export type ProfileInput = {
  name: string;
  loftName: string;
  location: string;
  website: string;
  bio: string;
};

/** Absolute address of a user's photo, or null when they have none. */
export const avatarSrc = (user?: Pick<AuthUser, 'avatarUrl'> | null) =>
  user?.avatarUrl ? `${API}${user.avatarUrl}` : null;

/** Up to two initials, used when there is no photo. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** A stable hue for a person's initials badge, so it doesn't change between visits. */
export function avatarHue(seed: string) {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

export const uploadAvatar = (blob: Blob) => {
  const body = new FormData();
  body.append('avatar', blob, 'avatar.jpg');
  return request<{ user: AuthUser }>('/account/avatar', { method: 'PUT', body });
};

/** "Chrome on Windows", "Safari on iPhone", ... from a browser's user-agent string. */
export function describeDevice(userAgent: string | null) {
  if (!userAgent) return 'Earlier sign-in (device not recorded)';
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : /curl|node|undici|okhttp|python/i.test(ua)
              ? 'Script or app'
              : 'Browser';
  const system = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : '';
  return system ? `${browser} on ${system}` : browser;
}

/** "just now", "5 minutes ago", "3 days ago". */
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const units: [number, string][] = [
    [60 * 60 * 24 * 365, 'year'],
    [60 * 60 * 24 * 30, 'month'],
    [60 * 60 * 24, 'day'],
    [60 * 60, 'hour'],
    [60, 'minute'],
  ];
  for (const [size, unit] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  }
  return 'just now';
}
