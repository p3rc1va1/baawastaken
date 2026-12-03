import { defineConfig, devices } from '@playwright/test';

const PORT = 8788;
const FIXTURES_PORT = 8789;
const EMPTY_PORT = 8790;
const GAMES_PORT = 8791;

/** Builds the site against a folder of fixture posts into its own output folder, then serves it. */
const fixtureServer = (blogDir: string, outDir: string, port: number) => ({
  command: `BLOG_DIR=${blogDir} ASTRO_OUT_DIR=${outDir} npx astro build && node tests/serve-static.mjs ${outDir} ${port}`,
  url: `http://127.0.0.1:${port}`,
  reuseExistingServer: !process.env.CI,
  timeout: 180_000,
});

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    // The real site, served the way Cloudflare does (including public/_headers).
    { name: 'chromium', testIgnore: ['**/blog/**', '**/blog-empty/**', '**/videos/**'], use: { ...devices['Desktop Chrome'] } },
    // 20 published fixture posts (and a draft): paging, scrolling, topics, videos.
    {
      name: 'blog-fixtures',
      testMatch: '**/blog/**/*.e2e.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${FIXTURES_PORT}` },
    },
    // No posts at all: empty states.
    {
      name: 'blog-empty',
      testMatch: '**/blog-empty/**/*.e2e.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${EMPTY_PORT}` },
    },
    // Fixture games and a fixture snapshot: six parts, an empty playlist and a game not yet synced.
    {
      name: 'videos-fixtures',
      testMatch: '**/videos/**/*.e2e.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${GAMES_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npm run build && npx wrangler dev --port ${PORT} --ip 127.0.0.1`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    fixtureServer('tests/fixtures/blog-20', 'dist-fixtures', FIXTURES_PORT),
    fixtureServer('tests/fixtures/blog-empty', 'dist-empty', EMPTY_PORT),
    {
      command: `GAMES_DIR=tests/fixtures/games YOUTUBE_SNAPSHOT=tests/fixtures/games-snapshot.json ASTRO_OUT_DIR=dist-games npx astro build && node tests/serve-static.mjs dist-games ${GAMES_PORT}`,
      url: `http://127.0.0.1:${GAMES_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
