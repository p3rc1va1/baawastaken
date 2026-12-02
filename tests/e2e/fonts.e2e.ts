import { expect, test } from '@playwright/test';

test('fonts load from our own origin and nothing third-party is requested', async ({ page, baseURL }) => {
  const hosts = new Set<string>();
  page.on('request', (req) => hosts.add(new URL(req.url()).host));

  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  expect([...hosts]).toEqual([new URL(baseURL!).host]);

  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family}:${f.weight}`),
  );
  // the pixel face in a single weight, plus the reading face only when the latest post card is shown
  const card = (await page.locator('.latest-post').count()) > 0;
  // (the medium weight only loads when the card's description has bold text)
  const families = [...new Set(loaded)].sort();
  if (card) {
    expect(families).toContain('DM Mono:400');
    expect(families.filter((f) => !f.startsWith('DM Mono:'))).toEqual(['Jersey 20:400']);
  } else {
    expect(families).toEqual(['Jersey 20:400']);
  }
});
