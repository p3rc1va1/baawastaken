import { expect, test, type Locator } from '@playwright/test';

async function box(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('element has no box');
  return b;
}

const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const width of [375, 768, 1280, 1920]) {
  test(`the menu overlaps nothing at ${width}px and has 44px targets`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Site' });
    const navBox = await box(nav);
    for (const sel of ['img.avatar', '.wordmark', '.tagline', '.shelves']) {
      expect(overlaps(navBox, await box(page.locator(sel).first())), sel).toBe(false);
    }
    const clock = page.locator('.clock');
    if (await clock.isVisible()) expect(overlaps(navBox, await box(clock)), 'clock').toBe(false);
    if (width >= 768) {
      // desktop and tablet: top right of the page, not left
      expect(navBox.x + navBox.width).toBeGreaterThan(width / 2);
      expect(navBox.y).toBeLessThan(120);
    }
    for (const link of await nav.getByRole('link').all()) {
      const b = await box(link);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
    const { s, c } = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    expect(s).toBeLessThanOrEqual(c);
  });
}

test('on phones the menu stacks under the wordmark', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  const nav = await box(page.getByRole('navigation', { name: 'Site' }));
  const word = await box(page.locator('.wordmark'));
  expect(nav.y).toBeGreaterThanOrEqual(word.y + word.height);
});

test('Home is the current page on the homepage, and the tab order is header, menu, then shelves', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  const order = await page.evaluate(() => {
    const focusable = [...document.querySelectorAll<HTMLElement>('a[href], button')];
    const idx = (el: Element | null) => (el ? focusable.indexOf(el as HTMLElement) : -1);
    return {
      nav: idx(document.querySelector('nav[aria-label="Site"] a')),
      shelf: idx(document.querySelector('.shelves a')),
    };
  });
  expect(order.nav).toBeGreaterThanOrEqual(0);
  expect(order.nav).toBeLessThan(order.shelf);
});
