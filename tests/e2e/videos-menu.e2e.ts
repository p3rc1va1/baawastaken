import { expect, test } from '@playwright/test';

for (const [path, current] of [['/', 'Home'], ['/blog', 'Blog'], ['/videos', 'Videos'], ['/videos/replaced', 'Videos']] as const) {
  test(`the menu on ${path} shows Home, Videos, Blog with ${current} current`, async ({ page }) => {
    await page.goto(path);
    const links = page.getByRole('navigation', { name: 'Site' }).getByRole('link');
    await expect(links).toHaveText(['Home', 'Videos', 'Blog']);
    for (const l of await links.all()) {
      const name = (await l.textContent())!.trim();
      if (name === current) await expect(l).toHaveAttribute('aria-current', 'page');
      else await expect(l).not.toHaveAttribute('aria-current', 'page');
    }
  });
}
