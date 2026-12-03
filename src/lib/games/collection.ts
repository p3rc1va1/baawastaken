import { getCollection, type CollectionEntry } from 'astro:content';
import { buildGame, tabOrder, type Game } from './games';
import { readSnapshot } from './snapshot';

export interface GameWithEntry extends Game {
  entry: CollectionEntry<'games'>;
}

/** Every game with its episodes from the snapshot, in tab order. */
export async function getGames(): Promise<GameWithEntry[]> {
  const snapshot = readSnapshot();
  const files = (await getCollection('games')).map((entry) => ({
    slug: entry.id,
    name: entry.data.name,
    playlistId: entry.data.playlistId,
    order: entry.data.order,
    intro: entry.body ?? '',
    entry,
  }));
  return tabOrder(files).map(({ entry, ...file }) => ({ ...buildGame(file, snapshot), entry }));
}
