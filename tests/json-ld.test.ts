import { describe, expect, test } from 'vitest';
import { socials } from '../src/data/socials';
import { blogPostingJsonLd, personJsonLd, profilePageJsonLd, serializeJsonLd, webSiteJsonLd } from '../src/lib/json-ld';

describe('structured data', () => {
  test('sameAs lists the seven social URLs, taken from socials.ts', () => {
    const person = personJsonLd();
    expect(person['sameAs']).toEqual(socials.map((s) => s.url));
    expect(socials).toHaveLength(7);
  });

  test('the profile page wraps the person, and the site is named', () => {
    const page = profilePageJsonLd();
    expect(page['@type']).toBe('ProfilePage');
    expect((page['mainEntity'] as Record<string, unknown>)['@type']).toBe('Person');
    expect(webSiteJsonLd()['@type']).toBe('WebSite');
    expect(webSiteJsonLd()['name']).toBe('BaaWasTaken');
  });

  test('every block serialises to JSON that parses back', () => {
    for (const block of [profilePageJsonLd(), webSiteJsonLd()]) {
      expect(JSON.parse(serializeJsonLd(block))).toEqual(block);
    }
  });

  test('a BlogPosting carries the post facts', () => {
    const posting = blogPostingJsonLd({ slug: 'hello', title: 'Hello', description: 'Hi', date: new Date('2026-01-02T00:00:00Z') });
    expect(posting['@type']).toBe('BlogPosting');
    expect(posting['url']).toBe('https://baawastaken.com/blog/hello');
    expect(posting['datePublished']).toBe('2026-01-02T00:00:00.000Z');
    expect(posting['dateModified']).toBe('2026-01-02T00:00:00.000Z');
  });

  test('a title containing </script> cannot break out of the script tag', () => {
    const posting = blogPostingJsonLd({ slug: 'x', title: '</script><script>alert(1)</script>', description: 'd', date: new Date(0) });
    const out = serializeJsonLd(posting);
    expect(out).not.toContain('<');
    expect(JSON.parse(out)['headline']).toBe('</script><script>alert(1)</script>');
  });
});
