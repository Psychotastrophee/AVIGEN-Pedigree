import { describe, expect, it } from 'vitest';
import { externalUrl, internalPath } from './links';

describe('assistant link safety', () => {
  it('keeps ordinary site paths', () => {
    expect(internalPath('/birds/abc?tab=pedigree#top')).toBe('/birds/abc?tab=pedigree#top');
  });

  it('rejects paths that browsers would send to another site', () => {
    for (const href of ['//evil.com', '/\\evil.com', '/\\/evil.com', '/a\u0000b', 'birds'])
      expect(internalPath(href)).toBeNull();
  });

  it('only allows http(s) external links and shows their host', () => {
    expect(externalUrl('https://www.example.org/page')).toEqual({
      href: 'https://www.example.org/page',
      host: 'example.org',
    });
    expect(externalUrl('javascript:alert(1)')).toBeNull();
    expect(externalUrl('data:text/html,hi')).toBeNull();
    expect(externalUrl('https://trusted.com@evil.com/')).toBeNull();
  });
});
