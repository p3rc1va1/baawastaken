/**
 * YouTube playlist handling for the game pages: ID checks, the URLs we link to, and parsing of one page of
 * `playlistItems.list`. Erasable TypeScript only, so the sync script runs it directly and the build imports it.
 */
import { isVideoId } from './feed.ts';

const PLAYLIST_ID = /^[A-Za-z0-9_-]{12,64}$/;

export function isPlaylistId(value: unknown): value is string {
  return typeof value === 'string' && PLAYLIST_ID.test(value);
}

export const playlistUrl = (playlistId: string) => `https://www.youtube.com/playlist?list=${playlistId}`;

/** A video's watch URL within its playlist. */
export const watchInPlaylistUrl = (videoId: string, playlistId: string) =>
  `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`;

const API = 'https://www.googleapis.com/youtube/v3/playlistItems';

/** One page of a playlist. The key is the only secret in the URL; callers must never log the whole URL. */
export function playlistItemsUrl(playlistId: string, apiKey: string, pageToken?: string): string {
  const q = new URLSearchParams({ part: 'snippet,contentDetails,status', maxResults: '50', playlistId });
  if (pageToken) q.set('pageToken', pageToken);
  q.set('key', apiKey);
  return `${API}?${q.toString()}`;
}

export interface PlaylistVideo {
  id: string;
  title: string;
  /** When the video itself was published, as an ISO 8601 UTC string. */
  published: string;
}

export interface PlaylistPage {
  videos: PlaylistVideo[];
  nextPageToken: string | null;
}

/** Parses one API page. Private, deleted and malformed items are skipped; a response that is not a playlist page throws. */
export function parsePlaylistPage(json: unknown): PlaylistPage {
  const data = json as { items?: unknown; nextPageToken?: unknown } | null;
  if (typeof data !== 'object' || data === null || !Array.isArray(data.items)) throw new Error('response is not a playlist page');
  const videos: PlaylistVideo[] = [];
  for (const raw of data.items as unknown[]) {
    const item = raw as { snippet?: { title?: unknown }; contentDetails?: { videoId?: unknown; videoPublishedAt?: unknown }; status?: { privacyStatus?: unknown } } | null;
    const id = item?.contentDetails?.videoId;
    const publishedAt = item?.contentDetails?.videoPublishedAt;
    const title = item?.snippet?.title;
    if (item?.status?.privacyStatus !== 'public') continue;
    if (!isVideoId(id) || typeof publishedAt !== 'string' || typeof title !== 'string' || !title.trim()) continue;
    const time = Date.parse(publishedAt);
    if (Number.isNaN(time)) continue;
    videos.push({ id, title: title.replace(/\s+/g, ' ').trim().slice(0, 200), published: new Date(time).toISOString() });
  }
  const next = data.nextPageToken;
  return { videos, nextPageToken: typeof next === 'string' && next ? next : null };
}

/** Videos this short or shorter are treated as Shorts and left out of game pages. */
export const SHORT_MAX_SECONDS = 180;

/** Seconds in an ISO 8601 duration such as `PT1H2M3S`, or null when it is not one. */
export function parseIsoDuration(value: unknown): number | null {
  const m = typeof value === 'string' ? /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value) : null;
  if (!m) return null;
  const [d, h, min, s] = [1, 2, 3, 4].map((i) => Number(m[i] ?? 0)) as [number, number, number, number];
  return d * 86400 + h * 3600 + min * 60 + s;
}

/** `videos.list` for up to 50 IDs: costs 1 quota unit. */
export function videoDurationsUrl(ids: string[], apiKey: string): string {
  const q = new URLSearchParams({ part: 'contentDetails', id: ids.join(',') });
  q.set('key', apiKey);
  return `https://www.googleapis.com/youtube/v3/videos?${q.toString()}`;
}

/** Duration in seconds per video ID from one `videos.list` response. Videos without a usable duration are left out. */
export function parseDurations(json: unknown): Map<string, number> {
  const items = (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error('response is not a video list');
  const out = new Map<string, number>();
  for (const it of items as { id?: unknown; contentDetails?: { duration?: unknown } }[]) {
    const seconds = parseIsoDuration(it?.contentDetails?.duration);
    if (isVideoId(it?.id) && seconds !== null) out.set(it.id, seconds);
  }
  return out;
}
