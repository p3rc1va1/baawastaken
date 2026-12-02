import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { site } from '../../data/site';
import { getPosts } from '../../lib/blog/collection';

export async function GET(context: APIContext) {
  const posts = await getPosts();
  return rss({
    title: `${site.name} blog`,
    description: 'Notes on games, tech and the cozy corner of the internet it lives in.',
    site: context.site ?? site.canonicalUrl,
    trailingSlash: false,
    items: posts.map((p) => ({
      title: p.entry.data.title,
      description: p.entry.data.description,
      pubDate: p.entry.data.date,
      link: `/blog/${p.slug}`,
    })),
  });
}
