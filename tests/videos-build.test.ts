import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { root } from './helpers';

// Builds the whole site against fixture games and a fixture snapshot, offline in spirit: the build reads files only.
const out = join(root, 'dist-test', 'games-site');
const page = (path: string) => readFileSync(join(out, path, 'index.html'), 'utf8');

beforeAll(() => {
  rmSync(out, { recursive: true, force: true });
  const r = spawnSync('npx', ['astro', 'build'], {
    env: {
      ...process.env,
      GAMES_DIR: join(root, 'tests/fixtures/games'),
      YOUTUBE_SNAPSHOT: join(root, 'tests/fixtures/games-snapshot.json'),
      ASTRO_OUT_DIR: out,
      YOUTUBE_API_KEY: '',
    },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
}, 120_000);
afterAll(() => rmSync(join(root, 'dist-test', 'games-site'), { recursive: true, force: true }));

const jsonLd = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));

describe('game page', () => {
  test('h1, intro, the two buttons with list= links', () => {
    const html = page('videos/alpha');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Alpha Quest<\/h1>/);
    expect(html).toContain('A test series with six parts.');
    expect(html).toContain('href="https://www.youtube.com/watch?v=aaaaaaaaa01&amp;list=PLalphaalphaalphaalphaalphaalpha1"');
    expect(html).toMatch(/>Watch from Part 1<\/a>/);
    expect(html).toContain('href="https://www.youtube.com/playlist?list=PLalphaalphaalphaalphaalphaalpha1"');
  });

  test('the guide lists six episodes in order, shows no separate part number, and highlights only the newest', () => {
    const html = page('videos/alpha');
    const rows = [...html.matchAll(/<a class="[^"]*\brow\b([^"]*)"[^>]*href="([^"]+)"[^>]*data-part="(\d+)"/g)];
    expect(rows.map((m) => m[3])).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(rows.every((m) => m[2]!.includes('&amp;list=PLalpha'))).toBe(true);
    expect(rows.filter((m) => m[1]!.includes('newest')).map((m) => m[3])).toEqual(['6']);
    expect(/<ol[\s\S]*<\/ol>/.exec(html)![0]).not.toMatch(/>Part \d/);
  });

  test('the TV shows the newest part with a /yt/ thumbnail and the label', () => {
    const html = page('videos/alpha');
    expect(html).toContain('Now showing: Part 6');
    expect(html).toContain('data-video-id="aaaaaaaaa06"');
    expect(html).toContain('src="/yt/aaaaaaaaa06.jpg"');
  });

  test('an empty playlist and a not-yet-synced game show "coming soon", with no TV or guide', () => {
    for (const slug of ['beta', 'gamma']) {
      const html = page(`videos/${slug}`);
      expect(html).toContain('coming soon');
      expect(html).not.toContain('class="tv"');
      expect(html).not.toContain('Episode guide');
      expect(html).not.toContain('Watch from Part 1');
      expect(html).toContain('Playlist on YouTube');
    }
  });

  test('channel tabs list every game plus All videos and mark the current one', () => {
    const html = page('videos/beta');
    const nav = /<nav aria-label="Games"[^>]*>([\s\S]*?)<\/nav>/.exec(html)![1]!;
    const links = [...nav.matchAll(/<a href="([^"]+)"([^>]*)>/g)];
    expect(links.map((m) => m[1])).toEqual(['/videos/alpha', '/videos/beta', '/videos/gamma', '/videos']);
    expect(links.filter((m) => m[2]!.includes('aria-current="page"')).map((m) => m[1])).toEqual(['/videos/beta']);
  });

  test('the menu lists Home, Videos, Blog with Videos current', () => {
    const nav = /<nav[^>]*aria-label="Site"[^>]*>([\s\S]*?)<\/nav>/.exec(page('videos/alpha'))![1]!;
    expect([...nav.matchAll(/<a href="([^"]+)"([^>]*)>\s*([^<]+?)\s*<\/a>/g)].map((m) => [m[3], m[2]!.includes('current')])).toEqual([['Home', false], ['Videos', true], ['Blog', false]]);
  });
});

describe('videos overview', () => {
  test('lists each game once, ordered by newest episode date, links resolve', () => {
    const html = page('videos');
    const hrefs = [...html.matchAll(/<a class="game[^"]*" href="(\/videos\/[^"]+)"/g)].map((m) => m[1]);
    // alpha has episodes; beta (empty) and gamma (not synced) come after, by name.
    expect(hrefs).toEqual(['/videos/alpha', '/videos/beta', '/videos/gamma']);
    for (const h of hrefs) expect(existsSync(join(out, h!, 'index.html'))).toBe(true);
    expect(html).toContain('6 parts');
  });
});

describe('search data', () => {
  test('titles name the game and are unique', () => {
    const titles = ['videos/alpha', 'videos/beta', 'videos/gamma', 'videos', ''].map((p) => /<title>([^<]*)<\/title>/.exec(page(p))![1]);
    expect(titles[0]).toBe('Alpha Quest playthrough, every part in order | BaaWasTaken');
    expect(new Set(titles).size).toBe(titles.length);
  });

  test('canonical URL and description', () => {
    const html = page('videos/alpha');
    expect(html).toContain('<link rel="canonical" href="https://baawastaken.com/videos/alpha"');
    expect(html).toContain('content="A test series with six parts. Latest: Part 6."');
  });

  test('JSON-LD parses, has the required VideoObject fields and is unique per page', () => {
    const all = ['alpha', 'beta', 'gamma'].map((s) => jsonLd(page(`videos/${s}`)));
    const a = all[0]![0];
    expect(a['@type']).toBe('CollectionPage');
    expect(a.mainEntity['@type']).toBe('VideoObject');
    for (const key of ['name', 'description', 'thumbnailUrl', 'uploadDate', 'embedUrl', 'contentUrl']) expect(a.mainEntity[key], key).toBeTruthy();
    expect(a.mainEntity.thumbnailUrl).toBe('https://baawastaken.com/yt/aaaaaaaaa06.jpg');
    expect(a.mainEntity.embedUrl).toBe('https://www.youtube-nocookie.com/embed/aaaaaaaaa06');
    expect(a.mainEntity.name).toBe('Alpha part 6: tricky & "quoted"');
    expect(all[1]![0].mainEntity).toBeUndefined();
    const ids = [...all.map((b) => b[0]['@id']), jsonLd(page('videos'))[0]['@id']];
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('the sitemap lists /videos and each game', () => {
    const xml = readFileSync(join(out, 'sitemap-0.xml'), 'utf8');
    for (const p of ['/videos', '/videos/alpha', '/videos/beta', '/videos/gamma']) expect(xml).toContain(`<loc>https://baawastaken.com${p}</loc>`);
  });
});

describe('offline and key-free build', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

  test('dist holds no i.ytimg.com or googleapis.com, and no key', () => {
    for (const f of files(out).filter((f) => /\.(html|js|css|xml|json|txt)$/.test(f))) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toContain('i.ytimg.com');
      expect(text, f).not.toContain('googleapis.com');
      expect(text, f).not.toMatch(/AIza[\w-]{20,}/);
    }
  });
});

describe('build-time validation of games', () => {
  const bad = (file: string, fm: string) => {
    const dir = join(root, 'dist-test', 'bad-games-src');
    rmSync(dir, { recursive: true, force: true });
    spawnSync('mkdir', ['-p', dir]);
    spawnSync('sh', ['-c', `printf '%s' "$1" > "$2/${file}"`, 'sh', `---\n${fm}\n---\n\nIntro.\n`, dir]);
    const r = spawnSync('npx', ['astro', 'build'], {
      env: { ...process.env, GAMES_DIR: dir, YOUTUBE_SNAPSHOT: join(root, 'tests/fixtures/games-snapshot.json'), ASTRO_OUT_DIR: join(root, 'dist-test', 'bad-games') },
      encoding: 'utf8',
    });
    rmSync(dir, { recursive: true, force: true });
    rmSync(join(root, 'dist-test', 'bad-games'), { recursive: true, force: true });
    return { status: r.status, output: `${r.stdout}\n${r.stderr}` };
  };

  test('a bad playlist ID fails the build and names the file', () => {
    const r = bad('broken.md', 'name: Broken\nplaylistId: nope');
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('broken.md');
    expect(r.output).toContain('playlistId');
  }, 60_000);

  test('a missing name fails the build and names the file', () => {
    const r = bad('nameless.md', 'playlistId: PLalphaalphaalphaalphaalphaalpha1');
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('nameless.md');
  }, 60_000);
});
