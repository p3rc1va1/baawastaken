import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, test } from 'vitest';
import SiteNav from '../src/components/SiteNav.astro';
import { site } from '../src/data/site';
import { isCurrent } from '../src/lib/nav';

describe('site menu', () => {
  test('isCurrent: Home only on /, Blog across its section', () => {
    expect(isCurrent('/', '/')).toBe(true);
    expect(isCurrent('/', '/blog')).toBe(false);
    expect(isCurrent('/blog', '/blog')).toBe(true);
    expect(isCurrent('/blog', '/blog/hello')).toBe(true);
    expect(isCurrent('/blog', '/blogger')).toBe(false);
    expect(isCurrent('/blog', '/blog/')).toBe(true);
  });

  test('renders one link per nav entry, in order, and marks only the current page', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(SiteNav, { props: { pathname: '/blog/page/2' } });
    const links = [...html.matchAll(/<a href="([^"]+)"([^>]*)>\s*([^<]+?)\s*<\/a>/g)];
    expect(links.map((m) => [m[3], m[1]])).toEqual(site.nav.map((n) => [n.label, n.href]));
    const current = links.filter((m) => m[2]!.includes('aria-current="page"'));
    expect(current.map((m) => m[3])).toEqual(['Blog']);
    expect(html).toContain('aria-label="Site"');
  });
});
