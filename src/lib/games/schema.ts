import { z } from 'astro/zod';
import { isPlaylistId } from '../youtube/playlist.ts';

/** `src/content/games/<slug>.md`: frontmatter is the game, the body is its intro. */
export const gameSchema = z.object({
  name: z.string().trim().min(1),
  playlistId: z.string().refine(isPlaylistId, 'must be a YouTube playlist ID (the list= part of the playlist URL)'),
  /** Tab order; lower first. Games without one come after, alphabetically. */
  order: z.number().int().optional(),
});

export type GameData = z.infer<typeof gameSchema>;
