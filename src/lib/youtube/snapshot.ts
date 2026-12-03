/**
 * The committed YouTube snapshot (src/data/youtube.json): the only place the site build reads YouTube
 * data from. Erasable TypeScript only, so the sync script can run it directly with Node.
 */
import { isVideoId } from './feed.ts';
import { isPlaylistId } from './playlist.ts';

export interface SnapshotVideo {
  title: string;
  /** Publish time as an ISO 8601 UTC string. */
  published: string;
  /** SHA-256 (hex) of the stored thumbnail, used to notice when YouTube's copy changes. */
  thumbSha256: string;
}

export interface Snapshot {
  version: 1;
  channelId: string;
  /** ID of the newest long-form upload, or null if none was ever captured. */
  latest: string | null;
  videos: Record<string, SnapshotVideo>;
  /** Public video IDs of each game playlist, in playlist order, by playlist ID. Left out of the file while empty. */
  playlists: Record<string, string[]>;
}

export const emptySnapshot = (channelId: string): Snapshot => ({ version: 1, channelId, latest: null, videos: {}, playlists: {} });

/** Parses and validates snapshot JSON. Throws an Error that says what is wrong. */
export function parseSnapshot(json: string): Snapshot {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    throw new Error(`snapshot is not valid JSON: ${(error as Error).message}`);
  }
  const bad = (why: string): never => {
    throw new Error(`invalid snapshot: ${why}`);
  };
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return bad('expected an object');
  const d = data as Record<string, unknown>;
  if (d['version'] !== 1) return bad(`unsupported version ${JSON.stringify(d['version'])}`);
  if (typeof d['channelId'] !== 'string' || !d['channelId']) return bad('channelId must be a non-empty string');
  const videos = d['videos'];
  if (typeof videos !== 'object' || videos === null || Array.isArray(videos)) return bad('videos must be an object');

  const out: Record<string, SnapshotVideo> = {};
  for (const [id, v] of Object.entries(videos)) {
    if (!isVideoId(id)) return bad(`"${id}" is not a video ID`);
    const r = v as Record<string, unknown> | null;
    if (typeof r !== 'object' || r === null) return bad(`video ${id} must be an object`);
    if (typeof r['title'] !== 'string' || !r['title']) return bad(`video ${id} needs a title`);
    if (typeof r['published'] !== 'string' || Number.isNaN(Date.parse(r['published']))) return bad(`video ${id} needs a valid published date`);
    if (typeof r['thumbSha256'] !== 'string' || !/^[0-9a-f]{64}$/.test(r['thumbSha256'])) return bad(`video ${id} needs a 64-character hex thumbSha256`);
    out[id] = { title: r['title'], published: r['published'], thumbSha256: r['thumbSha256'] };
  }

  const latest = d['latest'];
  if (latest !== null && typeof latest !== 'string') return bad('latest must be a video ID or null');
  if (typeof latest === 'string' && !(latest in out)) return bad(`latest "${latest}" is not in videos`);

  const rawLists = d['playlists'] ?? {};
  if (typeof rawLists !== 'object' || rawLists === null || Array.isArray(rawLists)) return bad('playlists must be an object');
  const playlists: Record<string, string[]> = {};
  for (const [pid, ids] of Object.entries(rawLists)) {
    if (!isPlaylistId(pid)) return bad(`"${pid}" is not a playlist ID`);
    if (!Array.isArray(ids)) return bad(`playlist ${pid} must be a list of video IDs`);
    for (const id of ids) if (typeof id !== 'string' || !(id in out)) return bad(`playlist ${pid} names "${String(id)}", which is not in videos`);
    playlists[pid] = [...(ids as string[])];
  }

  return { version: 1, channelId: d['channelId'], latest: latest ?? null, videos: out, playlists };
}

/** Deterministic JSON: sorted keys, two-space indent, trailing newline, no timestamps. */
export function serializeSnapshot(snapshot: Snapshot): string {
  const sort = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sort);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => [k, sort(v)]),
      );
    }
    return value;
  };
  const { playlists, ...rest } = snapshot;
  const out = Object.keys(playlists).length ? snapshot : rest;
  return `${JSON.stringify(sort(out), null, 2)}\n`;
}
