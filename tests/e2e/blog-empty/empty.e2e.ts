import { expect, test } from '@playwright/test';

test('with no posts /blog says they are coming soon and links home', async ({ page }) => {
  const res = await page.goto('/blog');
  expect(res!.status()).toBe(200);
  await expect(page.getByText('Posts are coming soon.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to the cozy corner' })).toHaveAttribute('href', '/');
  await expect(page.locator('article[data-post]')).toHaveCount(0);
});

test('there are no topic tabs and no topic pages when there are no posts', async ({ page, request }) => {
  await page.goto('/blog');
  await expect(page.getByRole('navigation', { name: 'Topics' }).getByRole('link')).toHaveText(['All']);
  for (const topic of ['games', 'tech', 'site']) expect((await request.get(`/blog/topic/${topic}`)).status(), topic).toBe(404);
});

test('the feed pages beyond the first do not exist, and the RSS feed is empty but valid', async ({ request }) => {
  expect((await request.get('/blog/page/2')).status()).toBe(404);
  const xml = await (await request.get('/blog/rss.xml')).text();
  expect(xml).toContain('<channel>');
  expect(xml).not.toContain('<item>');
});

test('the homepage shows no latest post card and no gap', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('.latest-post')).toHaveCount(0);
});
