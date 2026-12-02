import { expect, test } from '@playwright/test';

const slugs = (page: import('@playwright/test').Page) =>
  page.locator('article[data-post]').evaluateAll((els) => els.map((el) => el.getAttribute('data-post')!));

// 20 published fixture posts: post-20 is newest (the draft is not published).
const newestFirst = Array.from({ length: 20 }, (_, i) => `post-${String(20 - i).padStart(2, '0')}`);

test.describe('numbered pages', () => {
  test('/blog holds the 8 newest posts, newest first, with a next link', async ({ page }) => {
    await page.goto('/blog');
    expect(await slugs(page)).toEqual(newestFirst.slice(0, 8));
    await expect(page.locator('link[rel="next"]')).toHaveAttribute('href', '/blog/page/2');
    await expect(page.locator('a[rel="next"]')).toHaveAttribute('href', '/blog/page/2');
  });

  test('there are exactly 3 pages: 8, 8 and 4 posts, and no page 4', async ({ page }) => {
    await page.goto('/blog/page/2');
    expect(await slugs(page)).toEqual(newestFirst.slice(8, 16));
    await page.goto('/blog/page/3');
    expect(await slugs(page)).toEqual(newestFirst.slice(16));
    await expect(page.locator('link[rel="next"]')).toHaveCount(0);
    await expect(page.locator('p.end')).toBeVisible();
    const res = await page.goto('/blog/page/4');
    expect(res!.status()).toBe(404);
  });

  test('page 1 is only at /blog (no /blog/page/1)', async ({ request }) => {
    expect((await request.get('/blog/page/1')).status()).toBe(404);
  });

  test('numbered pages have their own canonical URL; the draft is nowhere', async ({ page, request }) => {
    await page.goto('/blog/page/2');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://baawastaken.com/blog/page/2');
    expect((await request.get('/blog/post-99-draft')).status()).toBe(404);
    const all = (await (await request.get('/blog')).text()) + (await (await request.get('/blog/page/3')).text());
    expect(all).not.toContain('Draft fixture');
  });

  test('a post title links to its own page and the body is rendered Markdown', async ({ page }) => {
    await page.goto('/blog');
    const first = page.locator('article[data-post="post-20"]');
    await expect(first.locator('h2.title')).toHaveText('Fixture post 20');
    await expect(first.getByRole('link', { name: 'Fixture post 20' })).toHaveAttribute('href', '/blog/post-20');
    await expect(first.locator('strong')).toHaveText('bold text');
  });
});

test.describe('topics', () => {
  const counts = { games: 6, tech: 7, site: 7 } as const;

  for (const [topic, count] of Object.entries(counts)) {
    test(`/blog/topic/${topic} holds only ${topic} posts (${count})`, async ({ page }) => {
      await page.goto(`/blog/topic/${topic}`);
      const found = await slugs(page);
      expect(found).toHaveLength(count);
      for (const slug of found) {
        const n = Number(slug.slice(5));
        expect(['games', 'tech', 'site'][n % 3]).toBe(topic);
      }
      expect(found).toEqual([...found].sort().reverse()); // newest first
    });
  }

  test('a topic with no posts has no page', async ({ request }) => {
    expect((await request.get('/blog/topic/cooking')).status()).toBe(404);
  });

  test('the tabs link to each topic and mark the current one', async ({ page }) => {
    await page.goto('/blog/topic/tech');
    const tabs = page.getByRole('navigation', { name: 'Topics' });
    // only topics that have posts get a tab
    await expect(tabs.getByRole('link')).toHaveText(['All', 'Games', 'Site', 'Tech']);
    await expect(tabs.getByRole('link', { name: 'Tech' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.locator('[aria-current]')).toHaveCount(1);
    await tabs.getByRole('link', { name: 'All' }).click();
    await expect(page).toHaveURL(/\/blog$/);
    await expect(page.getByRole('navigation', { name: 'Topics' }).getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
  });
});

test.describe('a single post', () => {
  test('a middle post: h1 title, author line, body, All posts link, BlogPosting, marker and the 3 older posts', async ({ page }) => {
    await page.goto('/blog/post-10');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('Fixture post 10');
    await expect(page.locator('article[data-post="post-10"] .byline')).toContainText('BaaWasTaken');
    await expect(page.getByRole('link', { name: 'All posts' })).toHaveAttribute('href', '/blog');
    expect(await slugs(page)).toEqual(['post-10', 'post-09', 'post-08', 'post-07']);
    await expect(page.getByText('Keep scrolling for older posts')).toBeVisible();
    // the 4th older post (post-06) sits at index 14 -> numbered page 2
    await expect(page.locator('a[rel="next"]')).toHaveAttribute('href', '/blog/page/2');
    const ld = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent!)));
    expect(ld).toHaveLength(1);
    expect(ld[0]['@type']).toBe('BlogPosting');
    expect(ld[0].headline).toBe('Fixture post 10');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://baawastaken.com/blog/post-10');
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  });

  test('the oldest post has no marker and nothing below it', async ({ page }) => {
    await page.goto('/blog/post-01');
    expect(await slugs(page)).toEqual(['post-01']);
    await expect(page.getByText('Keep scrolling for older posts')).toHaveCount(0);
    await expect(page.locator('a[rel="next"]')).toHaveCount(0);
  });

  test('an unknown slug and reserved paths return the 404 page', async ({ page }) => {
    for (const path of ['/blog/nope', '/blog/page', '/blog/topic/cooking']) {
      const res = await page.goto(path);
      expect(res!.status(), path).toBe(404);
      await expect(page.getByRole('heading', { level: 1 }), path).toHaveText('Page not found');
    }
  });
});

test('the RSS feed is well-formed, newest first, and has no drafts', async ({ request, page }) => {
  const res = await request.get('/blog/rss.xml');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('xml');
  const xml = await res.text();
  const parsed = await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    return [...doc.querySelectorAll('item')].map((i) => ({
      title: i.querySelector('title')!.textContent,
      link: i.querySelector('link')!.textContent,
      date: i.querySelector('pubDate')!.textContent,
      description: i.querySelector('description')!.textContent,
    }));
  }, xml);
  expect(parsed).not.toBeNull();
  expect(parsed!.map((i) => i.title)).toEqual(newestFirst.map((s) => `Fixture post ${s.slice(5)}`));
  expect(parsed![0]!.link).toBe('https://baawastaken.com/blog/post-20');
  expect(xml).not.toContain('Draft fixture');
  const times = parsed!.map((i) => Date.parse(i.date!));
  expect(times).toEqual([...times].sort((a, b) => b - a));
});

test('every blog page links the RSS feed from its head, and the sitemap lists every post but not /og or /404', async ({ page, request }) => {
  for (const path of ['/blog', '/blog/page/2', '/blog/post-10', '/blog/topic/games']) {
    await page.goto(path);
    await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]'), path).toHaveAttribute('href', '/blog/rss.xml');
  }
  const index = await (await request.get('/sitemap-index.xml')).text();
  const sitemap = await (await request.get(new URL(index.match(/<loc>([^<]+)<\/loc>/)![1]!).pathname)).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  for (const slug of newestFirst) expect(locs).toContain(`https://baawastaken.com/blog/${slug}`);
  expect(locs).toContain('https://baawastaken.com/');
  expect(locs.some((l) => /\/(og|404)\/?$/.test(l))).toBe(false);
  expect(locs.some((l) => l.includes('draft'))).toBe(false);
});
