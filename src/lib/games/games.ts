/**
 * Game pages as data: a game file plus the playlist the YouTube snapshot holds for it. Pure functions, no
 * network and no Astro imports, so they are unit-tested directly and a build never contacts YouTube.
 */
import type { Snapshot } from '../youtube/snapshot.ts';
import { playlistUrl, watchInPlaylistUrl } from '../youtube/playlist.ts';

export interface GameFile {
  slug: string;
  name: string;
  playlistId: string;
  order?: number | undefined;
  /** The intro, as the Markdown body of the game file. */
  intro: string;
}

export interface Episode {
  /** Position among the public items, plus one. */
  part: number;
  id: string;
  title: string;
  published: string;
  /** Watch URL within the playlist. */
  href: string;
}

export interface Game extends GameFile {
  episodes: Episode[];
  /** The most recently published episode, or null while the playlist is empty or not yet synced. */
  newest: Episode | null;
  firstHref: string | null;
  playlistHref: string;
}

export function buildGame(file: GameFile, snapshot: Snapshot): Game {
  const ids = snapshot.playlists[file.playlistId] ?? [];
  const episodes: Episode[] = [];
  for (const id of ids) {
    const v = snapshot.videos[id];
    if (!v) continue;
    episodes.push({ part: episodes.length + 1, id, title: v.title, published: v.published, href: watchInPlaylistUrl(id, file.playlistId) });
  }
  // The newest is the latest published; on a tie, the later part.
  let newest: Episode | null = null;
  for (const e of episodes) if (!newest || Date.parse(e.published) >= Date.parse(newest.published)) newest = e;
  return { ...file, episodes, newest, firstHref: episodes[0]?.href ?? null, playlistHref: playlistUrl(file.playlistId) };
}

/** Tab order: `order` first (lower first), then the rest by name. */
export function tabOrder<T extends { name: string; order?: number | undefined }>(games: T[]): T[] {
  return [...games].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name));
}

/** The overview: most recently updated game first; games with no episodes last, by name. */
export function overviewOrder(games: Game[]): Game[] {
  const time = (g: Game) => (g.newest ? Date.parse(g.newest.published) : -Infinity);
  return [...games].sort((a, b) => time(b) - time(a) || a.name.localeCompare(b.name));
}

/** Plain text of a Markdown intro: no markup, collapsed whitespace. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first sentence of the intro (or all of it when it has no full stop). */
export function firstSentence(markdown: string): string {
  const text = plainText(markdown);
  const m = /^.*?[.!?](?=\s|$)/.exec(text);
  return m ? m[0] : text;
}

/** The page description: the intro's first sentence, then the newest part. */
export function gameDescription(game: Game): string {
  const intro = firstSentence(game.intro);
  const latest = game.newest ? ` Latest: Part ${game.newest.part}.` : ' First episode coming soon.';
  return `${intro}${latest}`.trim();
}

export const gameTitle = (game: Pick<Game, 'name'>) => `${game.name} playthrough, every part in order | BaaWasTaken`;
