import { describe, expect, it } from 'vitest';
import { avatarHue, describeDevice, initials, timeAgo } from './account';

describe('account helpers', () => {
  it('makes initials from a name', () => {
    expect(initials('Demo Breeder')).toBe('DB');
    expect(initials('  marie   van der berg ')).toBe('MB');
    expect(initials('Cher')).toBe('C');
    expect(initials('')).toBe('?');
  });

  it('gives each person a stable colour', () => {
    expect(avatarHue('user-1')).toBe(avatarHue('user-1'));
    expect(avatarHue('user-1')).toBeGreaterThanOrEqual(0);
    expect(avatarHue('user-1')).toBeLessThan(360);
  });

  it('names devices from their browser string', () => {
    const windowsChrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
    const iphoneSafari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const macEdge =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 Edg/141.0';
    expect(describeDevice(windowsChrome)).toBe('Chrome on Windows');
    expect(describeDevice(iphoneSafari)).toBe('Safari on iPhone');
    expect(describeDevice(macEdge)).toBe('Edge on Mac');
    expect(describeDevice(null)).toMatch(/not recorded/);
  });

  it('says how long ago something happened', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(timeAgo('2026-12-13T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-13T11:55:00Z', now)).toBe('5 minutes ago');
    expect(timeAgo('2026-12-13T11:00:00Z', now)).toBe('1 hour ago');
    expect(timeAgo('2026-12-10T12:00:00Z', now)).toBe('3 days ago');
  });
});
