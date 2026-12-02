import { expect, test, type Page } from '@playwright/test';

const newestFirst = Array.from({ length: 20 }, (_, i) => `post-${String(20 - i).padStart(2, '0')}`);
const slugs = (page: Page) => page.locator('article[data-post]').evaluateAll((els) => els.map((el) => el.getAttribute('data-post')!));

/** Scrolls to the bottom until the "That's every post" line is visible. */
async function scrollToTheEnd(page: Page) {
  const end = page.locator('p.end');
  for (let i = 0; i < 40 && !(await end.isVisible()); i++) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
  }
  await expect(end).toBeVisible();
}

test.describe('endless scroll on the feed', () => {
  test('scrolling loads every post in order with no duplicates, and the URL never changes', async ({ page }) => {
    await page.goto('/blog');
    expect(await slugs(page)).toHaveLength(8);
    await scrollToTheEnd(page);
    expect(await slugs(page)).toEqual(newestFirst);
    expect(page.url()).toMatch(/\/blog$/);
    // finished: no plain link and no loading line left
    await expect(page.locator('a[rel="next"]')).toBeHidden();
    await expect(page.locator('[data-loading]')).toBeHidden();
  });

  test('loading is announced through a polite live region', async ({ page }) => {
    await page.goto('/blog');
    const status = page.locator('[data-status]');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    const seen: string[] = [];
    await page.exposeFunction('record', (t: string) => seen.push(t));
    await page.evaluate(() => {
      const el = document.querySelector('[data-status]')!;
      new MutationObserver(() => (window as unknown as { record(t: string): void }).record(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
    });
    await scrollToTheEnd(page);
    expect(seen).toContain('Loading older posts');
    expect(seen).toContain("That's every post");
  });

  test('a failed fetch shows the "Older posts" link and keeps what is already shown', async ({ page }) => {
    await page.route('**/blog/page/2', (route) => route.abort());
    await page.goto('/blog');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const link = page.getByRole('link', { name: 'Older posts' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '/blog/page/2');
    await expect(page.locator('[data-loading]')).toBeHidden();
    expect(await slugs(page)).toHaveLength(8);
    await page.unroute('**/blog/page/2');
    await link.click();
    await expect(page).toHaveURL(/\/blog\/page\/2$/);
  });

  test('a non-OK response fails the same way', async ({ page }) => {
    await page.route('**/blog/page/2', (route) => route.fulfill({ status: 500, body: 'oops' }));
    await page.goto('/blog');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole('link', { name: 'Older posts' })).toBeVisible();
  });

  test('with JavaScript disabled the link is visible and works', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
    const page = await context.newPage();
    await page.goto('/blog');
    const link = page.getByRole('link', { name: 'Older posts' });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/blog\/page\/2$/);
    expect(await slugs(page)).toEqual(newestFirst.slice(8, 16));
    await context.close();
  });
});

test.describe('endless scroll under a single post and on topic pages', () => {
  test('from a middle post, scrolling continues through to the oldest post with no duplicates', async ({ page }) => {
    await page.goto('/blog/post-10');
    expect(await slugs(page)).toEqual(['post-10', 'post-09', 'post-08', 'post-07']);
    await scrollToTheEnd(page);
    expect(await slugs(page)).toEqual(newestFirst.slice(newestFirst.indexOf('post-10')));
    expect(page.url()).toMatch(/\/blog\/post-10$/);
  });

  test('from the newest post the whole feed follows, each post once', async ({ page }) => {
    await page.goto('/blog/post-20');
    await scrollToTheEnd(page);
    expect(await slugs(page)).toEqual(newestFirst);
  });

  test('on a topic page, scrolling stays inside the topic', async ({ page }) => {
    await page.goto('/blog/topic/site');
    await scrollToTheEnd(page);
    const found = await slugs(page);
    expect(found).toHaveLength(7);
    for (const s of found) expect(['games', 'tech', 'site'][Number(s.slice(5)) % 3]).toBe('site');
  });
});

test.describe('video in a post', () => {
  test('a captured video shows its thumbnail and title from our own origin', async ({ page }) => {
    await page.goto('/blog/post-05');
    const link = page.locator('article[data-post="post-05"] .video-link');
    await expect(link).toHaveAttribute('aria-label', /^Play video: .+/);
    await expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=mV9yIRuBD9Y');
    await expect(page.locator('article[data-post="post-05"] .thumb')).toHaveAttribute('src', '/yt/mV9yIRuBD9Y.jpg');
  });

  test('nothing is requested from YouTube until Play, then a privacy-friendly player replaces the thumbnail', async ({ page, baseURL }) => {
    const hosts = new Set<string>();
    page.on('request', (r) => hosts.add(new URL(r.url()).host));
    await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
    await page.goto('/blog/post-05');
    await page.waitForLoadState('networkidle');
    expect([...hosts].filter((h) => h !== new URL(baseURL!).host)).toEqual([]);
    await page.locator('article[data-post="post-05"] .video-link').click();
    const frame = page.locator('article[data-post="post-05"] iframe.embed');
    await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/mV9yIRuBD9Y\?autoplay=1/);
    await expect(page.locator('article[data-post="post-05"] .video-link')).toHaveCount(0);
    expect(page.url()).toMatch(/\/blog\/post-05$/);
  });

  test('a video that is not captured yet shows "Watch on YouTube" and the build still passed', async ({ page }) => {
    await page.goto('/blog/post-06');
    const link = page.locator('article[data-post="post-06"] .fallback-link');
    await expect(link).toHaveText('Watch on YouTube');
    await expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=AAAAAAAAAAA');
    await expect(page.locator('article[data-post="post-06"] .video-link')).toHaveCount(0);
  });

  test('a video in a post loaded by scrolling can be played (one player, not two)', async ({ page }) => {
    await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
    await page.goto('/blog');
    await scrollToTheEnd(page);
    await page.locator('article[data-post="post-05"] .video-link').click();
    await expect(page.locator('iframe.embed')).toHaveCount(1);
  });

  test('without JavaScript the thumbnail opens the video on YouTube', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
    const page = await context.newPage();
    await context.route('https://www.youtube.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>yt</title>' }));
    await page.goto('/blog/post-05');
    await page.locator('.video-link').click();
    await expect(page).toHaveURL('https://www.youtube.com/watch?v=mV9yIRuBD9Y');
    await context.close();
  });
});
