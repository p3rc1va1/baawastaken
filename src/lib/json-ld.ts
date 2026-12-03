import { site } from '../data/site';
import { socials } from '../data/socials';

export type JsonLd = Record<string, unknown>;

/** Serialises a structured-data block for a `<script type="application/ld+json">`. `<` is escaped so no text can close the tag. */
export function serializeJsonLd(block: object): string {
  return JSON.stringify(block).replace(/</g, '\\u003c');
}

const siteUrl = site.canonicalUrl;
const absolute = (path: string) => new URL(path, siteUrl).href;

/** BaaWasTaken as a person, with every social profile listed as the same identity. */
export function personJsonLd(): JsonLd {
  return {
    '@type': 'Person',
    '@id': `${siteUrl}#person`,
    name: site.name,
    url: siteUrl,
    image: absolute('/og.png'),
    description: site.description,
    sameAs: socials.map((s) => s.url),
  };
}

/** The homepage: a ProfilePage about the person. */
export function profilePageJsonLd(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${siteUrl}#profile`,
    url: siteUrl,
    name: site.title,
    mainEntity: personJsonLd(),
  };
}

export function webSiteJsonLd(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${siteUrl}#website`,
    name: site.name,
    url: siteUrl,
  };
}

export interface BlogPostingInput {
  slug: string;
  title: string;
  description: string;
  date: Date;
  updated?: Date | undefined;
}

export function blogPostingJsonLd(post: BlogPostingInput): JsonLd {
  const url = absolute(`/blog/${post.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#post`,
    url,
    mainEntityOfPage: url,
    headline: post.title,
    description: post.description,
    datePublished: post.date.toISOString(),
    dateModified: (post.updated ?? post.date).toISOString(),
    image: absolute('/og.png'),
    author: { '@type': 'Person', '@id': `${siteUrl}#person`, name: site.name, url: siteUrl },
    publisher: { '@type': 'Person', '@id': `${siteUrl}#person`, name: site.name, url: siteUrl },
    isPartOf: { '@type': 'WebSite', '@id': `${siteUrl}#website`, name: site.name, url: siteUrl },
  };
}

export interface GamePageInput {
  slug: string;
  name: string;
  /** The page description (intro's first sentence plus the part). */
  description: string;
  featured: { id: string; title: string; published: string; part: number } | null;
}

/** A game page: a CollectionPage whose main entity is the featured episode as a VideoObject. */
export function gamePageJsonLd(game: GamePageInput): JsonLd {
  const url = absolute(`/videos/${game.slug}`);
  const page: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#page`,
    url,
    name: `${game.name} playthrough`,
    description: game.description,
    isPartOf: { '@type': 'WebSite', '@id': `${siteUrl}#website`, name: site.name, url: siteUrl },
  };
  if (game.featured) {
    const f = game.featured;
    page['mainEntity'] = {
      '@type': 'VideoObject',
      '@id': `${url}#video`,
      name: f.title,
      description: game.description,
      thumbnailUrl: absolute(`/yt/${f.id}.jpg`),
      uploadDate: f.published,
      embedUrl: `https://www.youtube-nocookie.com/embed/${f.id}`,
      contentUrl: `https://www.youtube.com/watch?v=${f.id}`,
    };
  }
  return page;
}

/** The videos overview. */
export function videosOverviewJsonLd(): JsonLd {
  const url = absolute('/videos');
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#page`,
    url,
    name: 'Videos',
    description: videosOverviewDescription,
    isPartOf: { '@type': 'WebSite', '@id': `${siteUrl}#website`, name: site.name, url: siteUrl },
  };
}

export const videosOverviewDescription = 'Every game series on the BaaWasTaken channel, with each part in order.';
