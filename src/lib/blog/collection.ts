import { getCollection, type CollectionEntry } from 'astro:content';
import { collectTopics, inTopic, publishedNewestFirst, type PostSummary, type TopicInfo } from './posts';
import { topicLabel, topicSlug, type Topic } from './schema';

export interface Post extends PostSummary {
  /** The topic as written in the post, capitalised for display. */
  topicLabel: string;
  entry: CollectionEntry<'blog'>;
}

/** Every published post, newest first. Drafts never leave this function. */
export async function getPosts(): Promise<Post[]> {
  const entries = await getCollection('blog');
  return publishedNewestFirst(
    entries.map((entry) => ({ slug: entry.id, topic: topicSlug(entry.data.topic), topicLabel: topicLabel(entry.data.topic), date: entry.data.date, draft: entry.data.draft, entry })),
  );
}

/** Topics with at least one published post. */
export async function getTopics(): Promise<TopicInfo[]> {
  return collectTopics(await getPosts());
}

export async function getTopicPosts(topic: Topic): Promise<Post[]> {
  return inTopic(await getPosts(), topic);
}
