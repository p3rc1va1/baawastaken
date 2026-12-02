import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, test } from 'vitest';
import LatestPost from '../src/components/LatestPost.astro';
import { boldPieces } from '../src/lib/bold';

describe('boldPieces', () => {
  test('splits only **bold** markers', () => {
    expect(boldPieces('a **b** c')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c', bold: false },
    ]);
    expect(boldPieces('plain')).toEqual([{ text: 'plain', bold: false }]);
    expect(boldPieces('**x**')).toEqual([{ text: 'x', bold: true }]);
  });

  test('leaves other markup and stray stars alone', () => {
    expect(boldPieces('*em* and `code` and ** open')).toEqual([{ text: '*em* and `code` and ** open', bold: false }]);
  });
});

describe('<LatestPost>', () => {
  const render = async (description: string, title = 'Hello') =>
    (await AstroContainer.create()).renderToString(LatestPost, { props: { title, description, date: new Date('2026-03-02T00:00:00Z') } });

  test('renders bold as <strong>, escapes everything else, and links to /blog, named by its content', async () => {
    const html = await render('Try **this** <img src=x onerror=alert(1)> now', 'Tom & "Jerry"');
    expect(html).toMatch(/<strong[^>]*>this<\/strong>/);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('href="/blog"');
    expect(html).toContain('Latest post: ');
    expect(html).toContain('Tom &amp; &quot;Jerry&quot;');
    expect(html).toContain('Mar 2, 2026');
    expect(html).toContain('Read in Blog');
    expect(html).toContain("cat latest.md");
  });
});
