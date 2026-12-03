import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readGames, sync } from '../scripts/youtube-sync.ts';
import { gameSchema } from '../src/lib/games/schema.ts';
import { parseIsoDuration, parsePlaylistPage } from '../src/lib/youtube/playlist.ts';
import { parseSnapshot } from '../src/lib/youtube/snapshot.ts';

const KEY = 'AIzaSyTESTKEY-secret-value';
const PL = 'PLaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, n, 1, 2, 3]);
const A = 'aaaaaaaaaaa';
const ids = ['v1v1v1v1v1v', 'v2v2v2v2v2v', 'v3v3v3v3v3v', 'v4v4v4v4v4v'] as const;

const item = (id: string, title = `Part ${id}`, privacy = 'public', published: string | null = '2026-11-01T00:00:00Z') => ({
  snippet: { title },
  contentDetails: { videoId: id, ...(published ? { videoPublishedAt: published } : {}) },
  status: { privacyStatus: privacy },
});

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ytgames-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const game = (file: string, fm: string) => {
  mkdirSync(join(root, 'src/content/games'), { recursive: true });
  writeFileSync(join(root, 'src/content/games', file), `---\n${fm}\n---\n\nIntro.\n`);
};

type Pages = Record<string, unknown> | number;
/** A fake YouTube: feed, the playlist API (pages by token, or a status code) and thumbnails. */
function fakeFetch(pages: Pages[], durations: Record<string, string> = {}) {
  return vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes('/feeds/videos.xml')) {
      return new Response(`<feed><entry><yt:videoId>${A}</yt:videoId><title>Feed</title><link rel="alternate" href="https://www.youtube.com/watch?v=${A}"/><published>2026-11-30T00:00:00Z</published></entry></feed>`);
    }
    if (u.includes('/youtube/v3/playlistItems')) {
      const token = new URL(u).searchParams.get('pageToken');
      const page = pages[token ? Number(token.replace('p', '')) : 0]!;
      return typeof page === 'number' ? new Response(`{"error":"key=${KEY}"}`, { status: page }) : Response.json(page);
    }
    if (u.includes('/youtube/v3/videos')) {
      const wanted = (new URL(u).searchParams.get('id') ?? '').split(',');
      return Response.json({ items: wanted.map((id) => ({ id, contentDetails: { duration: durations[id] ?? 'PT12M30S' } })) });
    }
    if (u.includes('/vi/')) return new Response(jpeg(7));
    return new Response('x', { status: 404 });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

function tree(dir = root): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) Object.assign(out, tree(p));
    else out[p] = `${statSync(p).mtimeMs}:${readFileSync(p).toString('base64')}`;
  }
  return out;
}

const snap = () => parseSnapshot(readFileSync(join(root, 'src/data/youtube.json'), 'utf8'));

describe('game files', () => {
  test('the schema accepts a good game', () => {
    expect(gameSchema.parse({ name: 'Replaced', playlistId: PL, order: 1 })).toEqual({ name: 'Replaced', playlistId: PL, order: 1 });
  });

  test('the schema rejects a bad playlist ID and a missing name', () => {
    expect(gameSchema.safeParse({ name: 'X', playlistId: 'short' }).success).toBe(false);
    expect(gameSchema.safeParse({ name: 'X', playlistId: 'has spaces and ?? chars' }).success).toBe(false);
    expect(gameSchema.safeParse({ playlistId: PL }).success).toBe(false);
    expect(gameSchema.safeParse({ name: '  ', playlistId: PL }).success).toBe(false);
  });

  test('the sync reader fails naming the file for a bad ID or a missing name', () => {
    game('bad-id.md', 'name: Bad\nplaylistId: nope');
    expect(() => readGames(root)).toThrow(/bad-id\.md.*playlistId/);
    rmSync(join(root, 'src/content/games/bad-id.md'));
    game('no-name.md', `playlistId: ${PL}`);
    expect(() => readGames(root)).toThrow(/no-name\.md.*name/);
  });

  test('the real game files are valid', () => {
    const games = readGames(new URL('..', import.meta.url).pathname);
    expect(games.map((g) => g.name).sort()).toEqual(['Deadlock', 'Replaced']);
  });
});

describe('parsePlaylistPage', () => {
  test('skips private, deleted and malformed items', () => {
    const page = parsePlaylistPage({
      items: [item(ids[0]), item(ids[1], 'Private video', 'private'), item(ids[2], 'Deleted video', 'public', null), item('short'), item(ids[3])],
      nextPageToken: 'p1',
    });
    expect(page.videos.map((v) => v.id)).toEqual([ids[0], ids[3]]);
    expect(page.nextPageToken).toBe('p1');
  });

  test('rejects a response that is not a page', () => {
    expect(() => parsePlaylistPage({ error: {} })).toThrow(/not a playlist page/);
  });
});

describe('sync of game playlists', () => {
  beforeEach(() => game('replaced.md', `name: Replaced\nplaylistId: ${PL}`));

  test('pages through every page, in order, and stores videos with thumbnails', async () => {
    const fetchFn = fakeFetch([{ items: [item(ids[0]), item(ids[1])], nextPageToken: 'p1' }, { items: [item(ids[2])] }]);
    await sync({ root, fetchFn, apiKey: KEY });
    const s = snap();
    expect(s.playlists[PL]).toEqual([ids[0], ids[1], ids[2]]);
    expect(s.videos[ids[1]]!.title).toBe(`Part ${ids[1]}`);
    for (const id of ids.slice(0, 3)) expect(existsSync(join(root, 'public/yt', `${id}.jpg`))).toBe(true);
    const calls = fetchFn.mock.calls.map((c: unknown[]) => String(c[0])).filter((u: string) => u.includes('playlistItems'));
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('maxResults=50');
    expect(calls[0]).toContain(`playlistId=${PL}`);
  });

  test('leaves out a private item and a deleted item', async () => {
    const fetchFn = fakeFetch([{ items: [item(ids[0]), item(ids[1], 'Private video', 'private'), item(ids[2], 'Deleted video', 'public', null)] }]);
    await sync({ root, fetchFn, apiKey: KEY });
    expect(snap().playlists[PL]).toEqual([ids[0]]);
    expect(snap().videos[ids[1]]).toBeUndefined();
    expect(existsSync(join(root, 'public/yt', `${ids[1]}.jpg`))).toBe(false);
  });

  test('leaves out Shorts (3 minutes or less) and keeps part numbers to the long videos', async () => {
    const fetchFn = fakeFetch([{ items: [item(ids[0]), item(ids[1]), item(ids[2])] }], { [ids[1]]: 'PT45S', [ids[2]]: 'PT3M1S' });
    await sync({ root, fetchFn, apiKey: KEY });
    expect(snap().playlists[PL]).toEqual([ids[0], ids[2]]);
    expect(snap().videos[ids[1]]).toBeUndefined();
    expect(existsSync(join(root, 'public/yt', `${ids[1]}.jpg`))).toBe(false);
  });

  test('a failed length lookup changes nothing and does not leak the key', async () => {
    const base = fakeFetch([{ items: [item(ids[0])] }]);
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('/youtube/v3/videos') ? new Response(`key=${KEY}`, { status: 403 }) : base(url),
    ) as unknown as typeof fetch;
    const error = (await sync({ root, fetchFn, apiKey: KEY }).catch((e: Error) => e)) as Error;
    expect(error.message).toContain('Replaced');
    expect(error.message).not.toContain(KEY);
    expect(existsSync(join(root, 'src/data/youtube.json'))).toBe(false);
  });

  test('an empty playlist is stored as empty', async () => {
    await sync({ root, fetchFn: fakeFetch([{ items: [] }]), apiKey: KEY });
    expect(snap().playlists[PL]).toEqual([]);
  });

  test('a reordered playlist changes the stored order', async () => {
    await sync({ root, fetchFn: fakeFetch([{ items: [item(ids[0]), item(ids[1])] }]), apiKey: KEY });
    await sync({ root, fetchFn: fakeFetch([{ items: [item(ids[1]), item(ids[0])] }]), apiKey: KEY });
    expect(snap().playlists[PL]).toEqual([ids[1], ids[0]]);
  });

  test('HTTP 403: nothing changes, the log names the game and does not hold the key', async () => {
    await sync({ root, fetchFn: fakeFetch([{ items: [item(ids[0])] }]), apiKey: KEY });
    const before = tree();
    const error = await sync({ root, fetchFn: fakeFetch([403]), apiKey: KEY }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('Replaced');
    expect((error as Error).message).toContain('403');
    expect((error as Error).message).not.toContain(KEY);
    expect(tree()).toEqual(before);
  });

  test('a network error that mentions the key is scrubbed', async () => {
    const base = fakeFetch([]);
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('playlistItems')) throw new Error(`connect failed for https://x/?key=${KEY}`);
      return base(url);
    }) as unknown as typeof fetch;
    const error = (await sync({ root, fetchFn, apiKey: KEY }).catch((e: Error) => e)) as Error;
    expect(error.message).not.toContain(KEY);
  });

  test('a missing key fails the run and changes nothing', async () => {
    await expect(sync({ root, fetchFn: fakeFetch([{ items: [] }]), apiKey: undefined })).rejects.toThrow(/YOUTUBE_API_KEY/);
    expect(existsSync(join(root, 'src/data/youtube.json'))).toBe(false);
  });

  test('an unchanged state writes nothing', async () => {
    const pages = [{ items: [item(ids[0]), item(ids[1])] }];
    await sync({ root, fetchFn: fakeFetch(pages), apiKey: KEY });
    const before = tree();
    await new Promise((r) => setTimeout(r, 15));
    expect(await sync({ root, fetchFn: fakeFetch(pages), apiKey: KEY })).toBe('no change');
    expect(tree()).toEqual(before);
  });

  test('without games the key is not needed', async () => {
    rmSync(join(root, 'src/content/games'), { recursive: true });
    await sync({ root, fetchFn: fakeFetch([]), apiKey: undefined });
    expect(snap().playlists).toEqual({});
  });
});

test('parseIsoDuration', () => {
  expect(parseIsoDuration('PT45S')).toBe(45);
  expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
  expect(parseIsoDuration('PT3M')).toBe(180);
  expect(parseIsoDuration('nope')).toBeNull();
});
