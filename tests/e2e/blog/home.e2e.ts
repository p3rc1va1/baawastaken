import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('element has no box');
  return b;
};
const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function gotoHome(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
}

test('the card shows the newest post: prompt, date, title, highlighted description and a Read in Blog control', async ({ page }) => {
  await gotoHome(page, 1280);
  const card = page.locator('.latest-post');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Fixture post 20');
  await expect(card).toContainText('Mar 2, 2026');
  await expect(card).toContainText('Read in Blog');
  await expect(card.locator('strong')).toHaveText('bold');
  expect(await card.locator('strong').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(249, 215, 126)');
  await expect(card.locator('.prompt')).toHaveAttribute('aria-hidden', 'true');
  // the prompt is flavour; the draft is never shown
  await expect(card).not.toContainText('Draft fixture');
});

test('the whole card is one link to /blog, named after the post', async ({ page }) => {
  await gotoHome(page, 1280);
  const link = page.getByRole('link', { name: /^Latest post: .*Fixture post 20.*Read in Blog$/ });
  await expect(link).toHaveAttribute('href', '/blog');
  await link.click();
  await expect(page).toHaveURL(/\/blog$/);
  expect(await page.locator('article[data-post]').first().getAttribute('data-post')).toBe('post-20');
});

for (const width of [375, 1024, 1280]) {
  test(`at ${width}px the card sits below the window/TV, clear of the floor, with nothing overlapping`, async ({ page }) => {
    await gotoHome(page, width);
    const card = await box(page.locator('.latest-post'));
    const floor = await box(page.locator('.floor'));
    expect(card.y + card.height).toBeLessThanOrEqual(floor.y);
    for (const sel of ['.shelves', '.tv-col', '.contact', '.window']) {
      const el = page.locator(sel).first();
      if (await el.isVisible()) expect(overlaps(card, await box(el)), sel).toBe(false);
    }
    const { s, c } = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    expect(s).toBeLessThanOrEqual(c);
    await page.screenshot({ path: `test-results/home-card-${width}.png`, fullPage: true });
  });
}

test('on desktop the right-hand column is TV, window, card, in that order and raised by 48px', async ({ page }) => {
  await gotoHome(page, 1280);
  const tv = await box(page.locator('.tv-col'));
  const win = await box(page.locator('.window'));
  const card = await box(page.locator('.latest-post'));
  expect(tv.y + tv.height).toBeLessThanOrEqual(win.y + 1);
  expect(win.y + win.height).toBeLessThanOrEqual(card.y + 1);
  const shelves = await box(page.locator('.shelves'));
  expect(tv.y).toBeLessThan(shelves.y + 48);
  expect(await page.locator('.tv-cell').evaluate((el) => getComputedStyle(el).marginTop)).toBe('-48px');
});

test('on phones the order is shelves, TV, card, contact card', async ({ page }) => {
  await gotoHome(page, 375);
  const ys = [] as number[];
  for (const sel of ['.shelves', '.tv-col', '.latest-post', '.contact']) ys.push((await box(page.locator(sel).first())).y);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
});

test('the tab order is header and menu, links, latest video, latest post, contact', async ({ page }) => {
  await gotoHome(page, 1280);
  const order = await page.evaluate(() => {
    const focusable = [...document.querySelectorAll<HTMLElement>('a[href], button')];
    const at = (sel: string) => focusable.indexOf(document.querySelector<HTMLElement>(sel)!);
    return [at('nav[aria-label="Site"] a'), at('.shelves a'), at('.video-link'), at('.latest-post'), at('.contact button')];
  });
  expect(order.every((i) => i >= 0)).toBe(true);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

test('the screen reader outline names the menu and the card, and decoration stays hidden', async ({ page }) => {
  await gotoHome(page, 1280);
  const links = await page.evaluate(() => {
    const out: string[] = [];
    const walk = (el: Element) => {
      if (el.closest('[aria-hidden="true"], [hidden]')) return;
      if (el.tagName === 'A') out.push((el.textContent ?? '').trim().replace(/\s+/g, ' '));
      for (const c of el.children) walk(c);
    };
    walk(document.body);
    return out;
  });
  expect(links.slice(0, 3)).toEqual(['Home', 'Videos', 'Blog']);
  expect(links.some((l) => /Latest post: .*Fixture post 20.*Read in Blog/.test(l))).toBe(true);
  const exposedSvgs = await page.evaluate(() => [...document.querySelectorAll('svg')].filter((s) => !s.closest('[aria-hidden="true"]')).length);
  expect(exposedSvgs).toBe(0);
});

for (const width of [375, 1280]) {
  test(`axe finds no violations on the homepage with the card at ${width}px`, async ({ page }) => {
    await gotoHome(page, width);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}

test('the homepage loads DM Mono from our own origin when the card is shown', async ({ page, baseURL }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await gotoHome(page, 1280);
  await page.evaluate(() => document.fonts.ready);
  expect([...hosts]).toEqual([new URL(baseURL!).host]);
});
