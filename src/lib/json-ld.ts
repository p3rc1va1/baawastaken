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
