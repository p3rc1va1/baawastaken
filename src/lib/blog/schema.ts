
import { z } from 'astro/zod';
import { isVideoId } from '../youtube/feed.ts';

/** A topic's URL form: lower case, runs of other characters become one `-` ("Life/Philosophy" is `life-philosophy`). */
export function topicSlug(topic: string): string {
  return topic
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** How a topic is shown: as written, with a capital first letter. */
export const topicLabel = (topic: string): string => topic.trim().charAt(0).toUpperCase() + topic.trim().slice(1);

/** A topic's URL slug (see topicSlug). Topics are free text: a tab exists only for topics that have posts. */
export type Topic = string;

/** File names that would collide with blog routes (`/blog/page/2`, `/blog/topic/tech`, `/blog/rss.xml`). */
export const RESERVED_SLUGS: readonly string[] = ['page', 'topic', 'rss'];

export const postSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  description: z.string().min(1),
  topic: z
    .string()
    .trim()
    .min(1)
    .refine((t) => topicSlug(t) !== '', 'must contain at least one letter or number'),
  updated: z.coerce.date().optional(),
  video: z.string().refine(isVideoId, 'must be an 11-character YouTube video ID').optional(),
  draft: z.boolean().default(false),
});

export type PostData = z.infer<typeof postSchema>;

/** The slug is the file name without its extension. Throws, naming the file, when it collides with a route. */
export function slugFromFile(entry: string): string {
  const slug = entry.replace(/\.md$/, '');
  if (RESERVED_SLUGS.includes(slug)) {
    throw new Error(`src/content/blog/${entry}: the slug "${slug}" is reserved for blog routes (${RESERVED_SLUGS.join(', ')}). Rename the file.`);
  }
  return slug;
}
