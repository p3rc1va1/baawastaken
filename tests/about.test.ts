import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, test } from 'vitest';
import Header from '../src/components/Header.astro';

const render = async (props: Record<string, unknown>) => (await AstroContainer.create()).renderToString(Header, { props });

describe('header about paragraph', () => {
  test('is plain visible text right after the tagline', async () => {
    const html = await render({ about: 'BaaWasTaken makes cozy videos about tech and games.' });
    const tagline = html.indexOf('class="tagline');
    const about = html.indexOf('class="about');
    expect(tagline).toBeGreaterThan(-1);
    expect(about).toBeGreaterThan(tagline);
    expect(html).toMatch(/<p class="about[^"]*"[^>]*>BaaWasTaken makes cozy videos about tech and games\.<\/p>/);
    expect(html.slice(tagline, about)).not.toContain('<h');
  });

  test('renders nothing while the text is empty', async () => {
    expect(await render({ about: '' })).not.toContain('class="about');
  });
});
