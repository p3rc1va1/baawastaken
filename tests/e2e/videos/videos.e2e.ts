import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PL = 'PLalphaalphaalphaalphaalphaalpha1';

test('the game page shows the TV, label, buttons and the guide', async ({ page }) => {
  await page.goto('/videos/alpha');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alpha Quest');
  await expect(page.getByText('Now showing: Part 6')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Watch from Part 1' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=aaaaaaaaa01&list=${PL}`);
  await expect(page.getByRole('link', { name: 'Playlist on YouTube' })).toHaveAttribute('href', `https://www.youtube.com/playlist?list=${PL}`);
  const rows = page.locator('.row');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(5)).toHaveClass(/newest/);
  await expect(rows.nth(0)).not.toHaveClass(/newest/);
});

test('Play swaps the thumbnail for the player', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
  await page.goto('/videos/alpha');
  await page.locator('.video-link').click();
  await expect(page.locator('iframe.embed')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/aaaaaaaaa06\?autoplay=1/);
  expect(page.url()).toContain('/videos/alpha');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the TV is a plain link to the episode on youtube.com', async ({ page }) => {
    await page.goto('/videos/alpha');
    await expect(page.locator('.video-link')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=aaaaaaaaa06');
  });
});

test('channel tabs switch games', async ({ page }) => {
  await page.goto('/videos/alpha');
  const tabs = page.getByRole('navigation', { name: 'Games' });
  await expect(tabs.getByRole('link', { name: 'Alpha Quest' })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('link', { name: 'Beta Run' }).click();
  await expect(page).toHaveURL(/\/videos\/beta$/);
  await expect(tabs.getByRole('link', { name: 'Beta Run' })).toHaveAttribute('aria-current', 'page');
});

test('an empty or unsynced game says the first episode is coming soon', async ({ page }) => {
  for (const slug of ['beta', 'gamma']) {
    const res = await page.goto(`/videos/${slug}`);
    expect(res!.status()).toBe(200);
    await expect(page.getByText(/first episode is coming soon/i)).toBeVisible();
    await expect(page.locator('.tv')).toHaveCount(0);
    await expect(page.locator('.row')).toHaveCount(0);
  }
});

test('an unknown game is a 404', async ({ page }) => {
  expect((await page.goto('/videos/nope'))!.status()).toBe(404);
});

for (const path of ['/videos', '/videos/alpha', '/videos/beta']) {
  test(`${path} has no axe violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
}

for (const width of [320, 375, 768, 1280, 1920]) {
  test(`no horizontal scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/videos', '/videos/alpha']) {
      await page.goto(path);
      const { s, c } = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
      expect(s, path).toBeLessThanOrEqual(c);
    }
  });
}

for (const width of [375, 1280]) {
  test(`screenshot at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/videos/alpha');
    await page.screenshot({ path: info.outputPath(`game-${width}.png`), fullPage: true });
  });
}

test('on a narrow screen guide thumbnails are hidden and rows show part, title and date', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/videos/alpha');
  await expect(page.locator('.row .thumb').first()).toBeHidden();
  await expect(page.locator('.row').first()).toContainText(/Alpha part 1.*Oct 10, 2026/s);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('.row .thumb').first()).toBeVisible();
});

test('reduced motion stops the scanline and LED animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/videos/alpha');
  const names = await page.evaluate(() => [...document.querySelectorAll('.scan, .led')].map((e) => getComputedStyle(e).animationName));
  expect(names.length).toBeGreaterThan(0);
  expect(names.every((n) => n === 'none')).toBe(true);
});

test('keyboard focus moves through menu, tabs, TV, buttons, then the guide', async ({ page }) => {
  await page.goto('/videos/alpha');
  const order = await page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>('a[href]')];
    const idx = (sel: string) => els.indexOf(document.querySelector<HTMLElement>(sel)!);
    return [idx('nav[aria-label="Site"] a'), idx('nav[aria-label="Games"] a'), idx('.video-link'), idx('.btn'), idx('.row')];
  });
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order.every((i) => i >= 0)).toBe(true);
});
