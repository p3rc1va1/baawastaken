import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseSnapshot, type Snapshot } from '../youtube/snapshot.ts';

/**
 * The committed YouTube snapshot, read from disk at build time. YOUTUBE_SNAPSHOT lets the test suite build
 * the site against a fixture snapshot. No network is involved.
 */
export function readSnapshot(): Snapshot {
  const path = resolve(process.cwd(), process.env['YOUTUBE_SNAPSHOT'] ?? 'src/data/youtube.json');
  return parseSnapshot(readFileSync(path, 'utf8'));
}
