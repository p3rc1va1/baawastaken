import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const width of [375, 768, 1280]) {
  test(`the cat, plant and mug sit on the casing's top edge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/blog');
    const casing = await page.locator('.casing').first().boundingBox();
    expect(casing).not.toBeNull();
    const sprites = page.locator('.things .thing');
    await expect(sprites).toHaveCount(3);
    const bottoms = await sprites.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom));
    for (const b of bottoms) expect(Math.abs(b - casing!.y)).toBeLessThanOrEqual(0.5);
    // none of them reaches the tabs' text
    const tabs = await page.getByRole('navigation', { name: 'Topics' }).boundingBox();
    const tops = await sprites.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom));
    for (const t of tops) expect(t).toBeLessThanOrEqual(tabs!.y);
    // on the shared 4px grid: sprite sizes are whole multiples of 4px
    const sizes = await sprites.evaluateAll((els) => els.map((el) => [el.getBoundingClientRect().width, el.getBoundingClientRect().height]));
    for (const [w, h] of sizes) {
      expect(w! % 4).toBe(0);
      expect(h! % 4).toBe(0);
    }
    await page.screenshot({ path: `test-results/blog-terminal-${width}.png`, fullPage: false });
  });
}

test('the things and the prompt lines are hidden from assistive technology', async ({ page }) => {
  await page.goto('/blog/post-10');
  await expect(page.locator('.things')).toHaveAttribute('aria-hidden', 'true');
  const prompts = page.locator('.prompt');
  expect(await prompts.count()).toBeGreaterThan(0);
  for (const p of await prompts.all()) await expect(p).toHaveAttribute('aria-hidden', 'true');
  const exposedSvgs = await page.evaluate(() => [...document.querySelectorAll('svg')].filter((s) => !s.closest('[aria-hidden="true"]')).length);
  expect(exposedSvgs).toBe(0);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the cat, steam and cursor are frozen on a static frame', async ({ page }) => {
    await page.goto('/blog');
    const running = await page.evaluate(() => {
      const names: string[] = [];
      for (const el of document.querySelectorAll('.things *, .caret, .led')) {
        const n = getComputedStyle(el).animationName;
        if (n && n !== 'none') names.push(n);
      }
      return names;
    });
    expect(running).toEqual([]);
    // the cat shows its first frame only
    const frames = await page.locator('.things .cat .sprite-frame').evaluateAll((fs) => fs.map((f) => getComputedStyle(f).opacity));
    expect(frames).toEqual(['1', '0']);
    expect(await page.locator('.things .steam').evaluate((el) => getComputedStyle(el).display)).toBe('none');
  });
});

test('with motion allowed the cat, steam and cursor animate', async ({ page }) => {
  await page.goto('/blog');
  expect(await page.locator('.things .steam').evaluate((el) => getComputedStyle(el).animationName)).toBe('steam');
  expect(await page.locator('.things .cat .sprite-frame').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('frameA');
});

test.describe('reading typography', () => {
  test('headings are the pixel font with a jade #, body is DM Mono 17px/1.75, at most 68ch wide', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/blog/post-10');
    const h1 = page.locator('h1');
    expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Jersey 20');
    expect(await h1.evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"# "');
    expect(await h1.evaluate((el) => getComputedStyle(el, '::before').color)).toBe('rgb(93, 184, 142)');
    const prose = page.locator('article[data-post="post-10"] .prose p').first();
    const s = await prose.evaluate((el) => {
      const c = getComputedStyle(el);
      return { family: c.fontFamily, size: c.fontSize, lh: c.lineHeight, width: el.getBoundingClientRect().width };
    });
    expect(s.family).toContain('DM Mono');
    expect(s.size).toBe('17px');
    expect(parseFloat(s.lh)).toBeCloseTo(29.75, 1);
    // 68ch of DM Mono at 17px is a bit over 700px; the line never gets wider
    const ch = await page.evaluate(() => {
      const span = document.createElement('span');
      span.style.cssText = 'position:absolute;visibility:hidden;font:17px "DM Mono"';
      span.textContent = '0'.repeat(68);
      document.body.append(span);
      const w = span.getBoundingClientRect().width;
      span.remove();
      return w;
    });
    expect(s.width).toBeLessThanOrEqual(ch + 1);
  });

  test('bold text is a solid highlight block with dark ink', async ({ page }) => {
    await page.goto('/blog/post-10');
    const strong = page.locator('article[data-post="post-10"] .prose strong').first();
    const c = await strong.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }));
    expect(c.bg).toBe('rgb(249, 215, 126)');
    expect(c.color).toBe('rgb(30, 26, 23)');
  });

  test('every font and request stays on our own origin', async ({ page, baseURL }) => {
    const hosts = new Set<string>();
    page.on('request', (r) => hosts.add(new URL(r.url()).host));
    await page.goto('/blog/post-10');
    await page.evaluate(() => document.fonts.ready);
    expect([...hosts]).toEqual([new URL(baseURL!).host]);
    const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
    expect(new Set(loaded)).toEqual(new Set(['Jersey 20', 'DM Mono']));
  });
});

for (const [name, path] of [
  ['feed', '/blog'],
  ['post', '/blog/post-10'],
  ['topic', '/blog/topic/games'],
] as const) {
  for (const width of [375, 1280]) {
    test(`axe finds no violations on the ${name} page, and nothing overflows, at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      const { s, c } = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
      expect(s).toBeLessThanOrEqual(c);
    });
  }
}

test('the site menu on blog pages marks Blog current and Home leads to the homepage', async ({ page }) => {
  await page.goto('/blog/post-10');
  const nav = page.getByRole('navigation', { name: 'Site' });
  await expect(nav.getByRole('link', { name: 'Blog' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
});
