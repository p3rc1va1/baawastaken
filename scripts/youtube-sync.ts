/**
 * YouTube sync: the only code that talks to YouTube. Run by .github/workflows/youtube-sync.yml
 * (`node scripts/youtube-sync.ts`, Node 24 strips the types), and safe to run by hand.
 *
 * It reads the channel feed, picks the newest long-form upload, stores its thumbnail under public/yt/
 * and writes src/data/youtube.json. Any error throws before a single file is touched, and an
 * unchanged state writes nothing, so the caller can commit only when `git status` shows a change.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from '../src/data/site.ts';
import { feedUrl, isVideoId, parseLatestVideo, thumbSource, watchUrl } from '../src/lib/youtube/feed.ts';
import { emptySnapshot, parseSnapshot, serializeSnapshot, type Snapshot } from '../src/lib/youtube/snapshot.ts';

export interface SyncOptions {
  /** Repository root. */
  root: string;
  channelId?: string;
  fetchFn?: typeof fetch;
  /** Re-download stored thumbnails and compare hashes (done in the runs at minutes 2-6 of each hour). */
  recheckThumbnails?: boolean;
  timeoutMs?: number;
  /** Where warnings go (a post's video that cannot be fetched). Defaults to console.warn. */
  warn?: (message: string) => void;
}

export interface PostVideo {
  /** The post's file name, for messages. */
  file: string;
  id: string;
  /** The post's publish date as an ISO string (the snapshot needs a date for every video). */
  date: string;
}

/**
 * The `video` of every published post in src/content/blog/*.md. A deliberately small frontmatter
 * reader (flat `key: value` lines between `---` fences), so the script still needs no packages.
 */
export function readPostVideos(root: string): PostVideo[] {
  const dir = join(root, 'src/content/blog');
  if (!existsSync(dir)) return [];
  const out: PostVideo[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, file), 'utf8'));
    if (!m) continue;
    const fm: Record<string, string> = {};
    for (const line of m[1]!.split(/\r?\n/)) {
      const kv = /^([A-Za-z_][\w-]*):\s*(.*?)\s*$/.exec(line);
      if (kv) fm[kv[1]!] = kv[2]!.replace(/^(['"])(.*)\1$/, '$2');
    }
    const date = Date.parse(fm['date'] ?? '');
    if (fm['draft'] === 'true' || !isVideoId(fm['video']) || Number.isNaN(date)) continue;
    out.push({ file, id: fm['video'], date: new Date(date).toISOString() });
  }
  return out;
}

/** The video's title from YouTube's public oEmbed endpoint (no API key). */
async function fetchTitle(fetchFn: typeof fetch, id: string, timeoutMs: number): Promise<string> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`;
  const data = (await (await get(fetchFn, url, timeoutMs)).json()) as { title?: unknown };
  if (typeof data.title !== 'string' || !data.title) throw new Error(`oEmbed for ${id} has no title`);
  return data.title;
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

async function get(fetchFn: typeof fetch, url: string, timeoutMs: number): Promise<Response> {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${url} responded ${res.status}`);
  return res;
}

async function downloadThumbnail(fetchFn: typeof fetch, id: string, timeoutMs: number): Promise<Uint8Array> {
  const res = await get(fetchFn, thumbSource(id), timeoutMs);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg) throw new Error(`thumbnail for ${id} is not a JPEG image`);
  return bytes;
}

/** Returns a one-line summary of what changed ("no change" if nothing did). Throws on any failure. */
export async function sync(opts: SyncOptions): Promise<string> {
  const { root, channelId = site.youtubeChannelId, fetchFn = fetch, recheckThumbnails = false, timeoutMs = 15_000, warn = console.warn } = opts;
  const snapshotPath = join(root, 'src/data/youtube.json');
  const thumbDir = join(root, 'public/yt');
  const thumbFile = (id: string) => join(thumbDir, `${id}.jpg`);

  const oldText = existsSync(snapshotPath) ? readFileSync(snapshotPath, 'utf8') : null;
  const old: Snapshot = oldText === null ? emptySnapshot(channelId) : parseSnapshot(oldText);

  const feed = await (await get(fetchFn, feedUrl(channelId), timeoutMs)).text();
  const latest = parseLatestVideo(feed);
  if (!latest) throw new Error('the feed has no usable long-form video');

  // Gather everything first; nothing is written until every download has succeeded.
  const writes = new Map<string, Uint8Array>();
  const known = old.videos[latest.id];
  const stored = existsSync(thumbFile(latest.id));
  let thumbSha256 = known?.thumbSha256 ?? '';
  const notes: string[] = [];

  if (!known || !stored) {
    const bytes = await downloadThumbnail(fetchFn, latest.id, timeoutMs);
    thumbSha256 = sha256(bytes);
    writes.set(thumbFile(latest.id), bytes);
  } else if (recheckThumbnails) {
    const bytes = await downloadThumbnail(fetchFn, latest.id, timeoutMs);
    if (sha256(bytes) !== known.thumbSha256 || sha256(readFileSync(thumbFile(latest.id))) !== known.thumbSha256) {
      thumbSha256 = sha256(bytes);
      writes.set(thumbFile(latest.id), bytes);
      notes.push('thumbnail replaced');
    }
  }

  const videos: Snapshot['videos'] = { [latest.id]: { title: latest.title, published: latest.published, thumbSha256 } };

  // Videos named by published posts. Already captured ones are kept; new ones are fetched. A video that
  // cannot be fetched is skipped with a warning, and everything else still applies.
  for (const post of readPostVideos(root)) {
    if (post.id in videos) continue;
    const have = old.videos[post.id];
    if (have && existsSync(thumbFile(post.id))) {
      videos[post.id] = have;
      continue;
    }
    try {
      const title = have?.title ?? (await fetchTitle(fetchFn, post.id, timeoutMs));
      const bytes = await downloadThumbnail(fetchFn, post.id, timeoutMs);
      writes.set(thumbFile(post.id), bytes);
      videos[post.id] = { title, published: have?.published ?? post.date, thumbSha256: sha256(bytes) };
      notes.push(`captured ${post.id} for ${post.file}`);
    } catch (error) {
      warn(`youtube-sync: could not capture video ${post.id} for post ${post.file}: ${(error as Error).message}`);
    }
  }

  const next: Snapshot = { version: 1, channelId, latest: latest.id, videos };
  const nextText = serializeSnapshot(next);

  const stale = existsSync(thumbDir)
    ? readdirSync(thumbDir).filter((f) => f.endsWith('.jpg') && !(f.slice(0, -4) in next.videos))
    : [];

  if (nextText !== oldText) {
    mkdirSync(dirname(snapshotPath), { recursive: true });
    writeFileSync(snapshotPath, nextText);
    if (old.latest !== latest.id) notes.unshift(`latest is now ${latest.id}`);
    else notes.unshift('video details updated');
  }
  for (const [path, bytes] of writes) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  for (const f of stale) {
    unlinkSync(join(thumbDir, f));
    notes.push(`removed ${f}`);
  }
  if (writes.size && !notes.length) notes.push('thumbnail stored');

  return notes.length ? notes.join(', ') : 'no change';
}

if (import.meta.main) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const minute = new Date().getUTCMinutes();
  sync({ root, recheckThumbnails: minute >= 2 && minute <= 6 })
    .then((summary) => {
      const snap = parseSnapshot(readFileSync(join(root, 'src/data/youtube.json'), 'utf8'));
      console.log(`latest video: ${snap.latest}`);
      console.log(`youtube-sync: ${summary}`);
    })
    .catch((error: Error) => {
      console.error(`youtube-sync failed: ${error.message}`);
      process.exit(1);
    });
}
