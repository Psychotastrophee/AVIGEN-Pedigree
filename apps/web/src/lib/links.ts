const hasControlCharacter = (text: string) =>
  [...text].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);

/**
 * A same-site path such as "/birds/abc". Rejects "//host" and "/\host", which
 * browsers treat as links to another site, plus control characters and anything
 * that does not survive URL parsing as the same origin.
 */
export function internalPath(href: string): string | null {
  if (!/^\/(?![/\\])/.test(href) || href.includes('\\') || hasControlCharacter(href)) return null;
  try {
    // Any fixed origin works: we only check that parsing keeps the link on it.
    const base = 'https://same-site.invalid';
    const url = new URL(href, base);
    return url.origin === base ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

/** An http(s) link to another site, with its host shown so readers know where it goes. */
export function externalUrl(href: string): { href: string; host: string } | null {
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    const url = new URL(href);
    if (url.username || url.password) return null; // "https://site.com@evil.com" tricks
    return { href: url.href, host: url.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}
