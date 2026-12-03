/** Site-wide strings. Defined here once; everything else imports them. */
export const site = {
  name: 'BaaWasTaken',
  brand: 'BaaWasTaken',
  title: 'BaaWasTaken | Cozy pixel art, tech and games',
  description:
    'Home of BaaWasTaken: cozy pixel art, tech and games. Find the newest video and every channel in one place.',
  tagline: "I'm into tech and I play games sometimes. Grab a drink and come hang out.",
  about: 'I am a tech enthusiast who is trying to find his creative outlet through video games and content creation. Learning things along the way so come along and be a part of the journey!' as string,
  /** Where to write: a friendly address for fans, and one for business inquiries. */
  emails: {
    fans: 'hello@baawastaken.com',
    business: 'business@baawastaken.com',
  },
  /** The site menu, in order. Pages add themselves here. */
  nav: [
    { label: 'Home', href: '/' },
    { label: 'Videos', href: '/videos' },
    { label: 'Blog', href: '/blog' },
  ],
  canonicalUrl: 'https://baawastaken.com/',
  themeColor: '#323D39',
  youtubeChannelId: 'UC-MLQMe0PJR6v2d14VVb5fg',
  youtubeChannelUrl: 'https://www.youtube.com/@BaaWasTaken',
} as const;
