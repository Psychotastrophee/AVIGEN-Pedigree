import { createHash } from 'node:crypto';
import { HttpError } from './http.js';

/**
 * Refuses passwords that appear in known data breaches (NIST SP 800-63B rev. 4,
 * OWASP ASVS 5.0 V6.2). Uses the Pwned Passwords range API with k-anonymity: only
 * the first 5 characters of the password's SHA-1 hash leave the server, never the
 * password or its full hash. If the service is slow or down, the check is skipped
 * so sign-up keeps working. Off in tests, or with BREACHED_PASSWORD_CHECK=false.
 */
export async function isBreached(password: string, fetcher: typeof fetch = fetch) {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const response = await fetcher(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'avigen-password-check' },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return false;
    const body = await response.text();
    return body.split('\n').some((line) => {
      const [rest, count] = line.trim().split(':');
      return rest === suffix && Number(count) > 0; // padding lines have a count of 0
    });
  } catch {
    return false;
  }
}

export async function assertNotBreached(password: string) {
  if (process.env.NODE_ENV === 'test' || process.env.BREACHED_PASSWORD_CHECK === 'false') return;
  if (await isBreached(password))
    throw new HttpError(
      400,
      'This password has appeared in a known data breach, so it is easy to guess. Please choose a different one.',
    );
}
