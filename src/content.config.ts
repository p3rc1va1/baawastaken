import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { gameSchema } from './lib/games/schema';
import { postSchema, slugFromFile } from './lib/blog/schema';

const blog = defineCollection({
  // BLOG_DIR lets the test suite build the site against fixture posts.
  loader: glob({
    pattern: '*.md',
    base: process.env['BLOG_DIR'] ?? './src/content/blog',
    generateId: ({ entry }) => slugFromFile(entry),
  }),
  schema: postSchema,
});

const games = defineCollection({
  // GAMES_DIR lets the test suite build the site against fixture games.
  loader: glob({ pattern: '*.md', base: process.env['GAMES_DIR'] ?? './src/content/games' }),
  schema: gameSchema,
});

export const collections = { blog, games };
