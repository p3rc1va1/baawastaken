// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://baawastaken.com',
  output: 'static',
  // The test suite builds fixture sites into their own folders (see playwright.config.ts).
  outDir: process.env.ASTRO_OUT_DIR ?? './dist',
  trailingSlash: 'never',
  build: {
    inlineStylesheets: 'auto',
  },
  integrations: [
    sitemap({
      // /og is only rendered to be screenshotted; the 404 page is not a real page.
      filter: (page) => !/\/(og|404)\/?$/.test(new URL(page).pathname),
    }),
  ],
});
