import { describe, expect, test } from 'vitest';
import {
  inTopic,
  nextPagePath,
  olderUnder,
  collectTopics,
  pageCount,
  pagePath,
  pageSlice,
  publishedNewestFirst,
  type PostSummary,
} from '../src/lib/blog/posts';
import { postSchema, slugFromFile, topicLabel, topicSlug } from '../src/lib/blog/schema';

const post = (n: number, extra: Partial<PostSummary> = {}): PostSummary => ({
  slug: `p${String(n).padStart(2, '0')}`,
  topic: (['games', 'tech', 'site'] as const)[n % 3]!,
  date: new Date(Date.UTC(2026, 0, n)),
  draft: false,
  ...extra,
});

const valid = { title: 'Hi', date: '2026-01-02', description: 'A post', topic: 'tech' };

describe('post schema', () => {
  test('accepts a minimal post and defaults draft to false', () => {
    const r = postSchema.parse(valid);
    expect(r.draft).toBe(false);
    expect(r.date).toBeInstanceOf(Date);
  });

  test.each(['title', 'date', 'description', 'topic'])('a missing %s fails', (field) => {
    const bad: Record<string, unknown> = { ...valid };
    delete bad[field];
    const r = postSchema.safeParse(bad);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]!.path).toEqual([field]);
  });

  test('any topic is accepted, but not an empty one or one with no letters or numbers', () => {
    expect(postSchema.safeParse({ ...valid, topic: 'life/philosophy' }).success).toBe(true);
    expect(postSchema.safeParse({ ...valid, topic: '  ' }).success).toBe(false);
    expect(postSchema.safeParse({ ...valid, topic: '!!!' }).success).toBe(false);
  });

  test('rejects a malformed video ID, accepts a real one', () => {
    expect(postSchema.safeParse({ ...valid, video: 'short' }).success).toBe(false);
    expect(postSchema.safeParse({ ...valid, video: 'mV9yIRuBD9Y' }).success).toBe(true);
  });
});

describe('topics', () => {
  test('slugs are URL-safe and merge spellings', () => {
    expect(topicSlug('life/philosophy')).toBe('life-philosophy');
    expect(topicSlug('Life / Philosophy')).toBe('life-philosophy');
    expect(topicSlug('Café Talk')).toBe('cafe-talk');
    expect(topicSlug('tech')).toBe('tech');
  });

  test('labels keep the written text with a capital first letter', () => {
    expect(topicLabel('life/philosophy')).toBe('Life/philosophy');
    expect(topicLabel('This site')).toBe('This site');
  });

  test('only topics that have posts are listed, alphabetically, with counts', () => {
    const posts = [
      { topic: 'tech', topicLabel: 'Tech' },
      { topic: 'life-philosophy', topicLabel: 'Life/philosophy' },
      { topic: 'tech', topicLabel: 'tech' },
    ];
    expect(collectTopics(posts)).toEqual([
      { slug: 'life-philosophy', label: 'Life/philosophy', count: 1 },
      { slug: 'tech', label: 'Tech', count: 2 },
    ]);
    expect(collectTopics([])).toEqual([]);
  });
});

describe('slugs', () => {
  test('come from the file name', () => {
    expect(slugFromFile('how-i-built-this.md')).toBe('how-i-built-this');
  });

  test.each(['page', 'topic', 'rss'])('the reserved slug %s fails and names the file', (slug) => {
    expect(() => slugFromFile(`${slug}.md`)).toThrow(`${slug}.md`);
  });
});

describe('ordering and paging', () => {
  const posts = Array.from({ length: 20 }, (_, i) => post(i + 1));

  test('drafts are filtered out and posts are newest first', () => {
    const out = publishedNewestFirst([post(1), post(3, { draft: true }), post(2)]);
    expect(out.map((p) => p.slug)).toEqual(['p02', 'p01']);
  });

  test('20 posts make 3 pages of 8, 8 and 4; an empty list still has one page', () => {
    expect(pageCount(20)).toBe(3);
    expect(pageSlice(posts, 3)).toHaveLength(4);
    expect(pageCount(0)).toBe(1);
  });

  test('paths and next links', () => {
    expect(pagePath(1)).toBe('/blog');
    expect(pagePath(2)).toBe('/blog/page/2');
    expect(pagePath(1, 'tech')).toBe('/blog/topic/tech');
    expect(pagePath(3, 'tech')).toBe('/blog/topic/tech/page/3');
    expect(nextPagePath(1, 20)).toBe('/blog/page/2');
    expect(nextPagePath(3, 20)).toBeNull();
  });

  test('topics keep only their own posts', () => {
    expect(inTopic(posts, 'tech').every((p) => p.topic === 'tech')).toBe(true);
  });
});

describe('under a single post', () => {
  const all = Array.from({ length: 20 }, (_, i) => i);

  test('a middle post shows 3 older posts and points at the page holding the 4th', () => {
    const { older, next } = olderUnder(all, 5); // 4th older is index 9 -> page 2
    expect(older).toEqual([6, 7, 8]);
    expect(next).toBe('/blog/page/2');
  });

  test('the 4th older post can land on page 1 or 3', () => {
    expect(olderUnder(all, 0).next).toBe('/blog'); // index 4
    expect(olderUnder(all, 12).next).toBe('/blog/page/3'); // index 16
  });

  test('the oldest post has nothing below it, and a near-oldest post has no continuation', () => {
    expect(olderUnder(all, 19)).toEqual({ older: [], next: null });
    expect(olderUnder(all, 16)).toEqual({ older: [17, 18, 19], next: null });
  });
});
