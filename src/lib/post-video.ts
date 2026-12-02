import snapshotJson from '../data/youtube.json?raw';
import { parseSnapshot, type Snapshot } from './youtube/snapshot.ts';

/**
 * A post's video as the YouTube snapshot knows it, or null when the sync has not captured it yet.
 * Reads only the committed snapshot, so building a post never contacts YouTube.
 */
export function videoForPost(id: string | undefined, snapshot: Snapshot = parseSnapshot(snapshotJson)): { id: string; title: string } | null {
  const v = id === undefined ? undefined : snapshot.videos[id];
  return id !== undefined && v ? { id, title: v.title } : null;
}
