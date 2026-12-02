import type { Topic } from './schema.ts';

export const PAGE_SIZE = 8;
/** How many older posts a single post page shows before handing over to the numbered pages. */
export const OLDER_ON_POST = 3;

export interface PostSummary {
  slug: string;
  topic: Topic;
  date: Date;
  draft: boolean;
}

/** Published posts only, newest first (ties broken by slug so the order is stable). */
export function publishedNewestFirst<T extends PostSummary>(posts: readonly T[]): T[] {
  return posts
    .filter((p) => !p.draft)
    .sort((a, b) => b.date.getTime() - a.date.getTime() || (a.slug < b.slug ? -1 : 1));
}

export interface TopicInfo {
  slug: Topic;
  label: string;
  count: number;
}

/** The topics that actually have posts, alphabetically. The label is the first spelling seen, newest post first. */
export function collectTopics(posts: readonly { topic: Topic; topicLabel: string }[]): TopicInfo[] {
  const found = new Map<Topic, TopicInfo>();
  for (const p of posts) {
    const have = found.get(p.topic);
    if (have) have.count++;
    else found.set(p.topic, { slug: p.topic, label: p.topicLabel, count: 1 });
  }
  return [...found.values()].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

export function inTopic<T extends PostSummary>(posts: readonly T[], topic: Topic): T[] {
  return posts.filter((p) => p.topic === topic);
}

export const pageCount = (total: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(total / size));

export function pageSlice<T>(posts: readonly T[], page: number, size = PAGE_SIZE): T[] {
  return posts.slice((page - 1) * size, page * size);
}

/** `/blog`, `/blog/page/2`, `/blog/topic/tech`, `/blog/topic/tech/page/2` */
export function pagePath(page: number, topic?: Topic): string {
  const base = topic ? `/blog/topic/${topic}` : '/blog';
  return page <= 1 ? base : `${base}/page/${page}`;
}

/** Path of the next (older) numbered page, or null on the last page. */
export function nextPagePath(page: number, total: number, topic?: Topic): string | null {
  return page < pageCount(total) ? pagePath(page + 1, topic) : null;
}

/**
 * What sits under a single post: the next few older posts, and the numbered page
 * that continues from there (null when nothing older remains).
 */
export function olderUnder<T>(all: readonly T[], index: number, shown = OLDER_ON_POST, size = PAGE_SIZE) {
  const older = all.slice(index + 1, index + 1 + shown);
  const fourthIndex = index + 1 + shown;
  const next = fourthIndex < all.length ? pagePath(Math.floor(fourthIndex / size) + 1) : null;
  return { older, next };
}
