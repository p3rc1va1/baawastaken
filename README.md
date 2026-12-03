# baawastaken.com

[![How baawastaken.com works: a Cloudflare cron Worker starts the youtube-sync GitHub Action every 5 minutes, which reads YouTube and commits to main only when something changed; every push to main is built by Astro and served by Cloudflare as static files](docs/architecture.svg)](https://claude.ai/artifact/Ku2TnQVrGNCTSUaXx5Tx88)

The home page of **BaaWasTaken**: a cozy pixel-art room with a shelf of links to every channel (YouTube, Twitch, Kick, Discord, Instagram, TikTok, Ko-fi), a TV showing the newest YouTube upload, and a "Say hi" card.

It is a static [Astro](https://astro.build) site served from [Cloudflare](https://developers.cloudflare.com/workers/static-assets/) as plain static files: no code runs when someone visits. A GitHub Actions job, started every 5 minutes by a small separate Cloudflare timer, keeps the latest YouTube video up to date (see below).

## Run it

You need **Node 24** (`.nvmrc`; Astro 7 needs at least 22.23.4).

```sh
npm install
npm run dev          # http://localhost:4321, with hot reload
```

`npm run dev` shows the video in the committed snapshot (`src/data/youtube.json`). To serve the built site the way Cloudflare does (including `public/_headers`), build first and use Wrangler:

```sh
npm run build
npx wrangler dev     # http://localhost:8787
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Astro dev server |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves `dist/` with Astro's preview server |
| `npm run sync` | Runs the YouTube sync once (same as the scheduled job) |
| `npm run check` | Type-checks the site, scripts and tests |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests against `wrangler dev` (builds first) |
| `npm run avatar` | Regenerates the avatar and favicons from `media/channel profile image.png` |
| `npm run og` | Builds the site and regenerates the share image `public/og.png` |

The first time you run the browser tests, install the browser: `npx playwright install chromium`.

## Change something

**A link or its wording.** Edit `src/data/socials.ts`. Each entry has the name, short description, URL, which shelf it sits on and which logo it uses. The order in the file is the order on the page.

**The contact emails, tagline, title or description.** Edit `src/data/site.ts`: `emails.fans` (hello@…) and `emails.business` are the two addresses on the "Say hi" card. These strings live only there; the card's wording is in `src/components/ContactCard.astro`.

**A logo or any other pixel art.** Sprites are text: each character is a pixel and the palette says which colour. They live in `src/sprites/` (`logos.ts`, `scene.ts`, `ui.ts`). One art pixel is drawn 4 screen pixels wide, so everything stays on one grid, and `npm test` fails if a sprite is malformed (ragged rows, a colour missing from the palette, and so on).

**Colours and spacing.** `src/styles/tokens.css`. Nothing else may contain a raw colour (a test enforces it).

**The font.** The whole page uses one typeface, Jersey 20 (`--font` in `tokens.css`). It has one weight, so headings differ by size and colour, and the sizes in `tokens.css` are bigger than you would use for a normal font. The wordmark and address sizes step down on narrow screens so they stay on one line; tests check this from 320px up.

After changing the share image's look (`src/pages/og.astro`), run `npm run og` and commit the new `public/og.png`.

## Writing a blog post

Posts are Markdown files in `src/content/blog/`. Push one to `main` and it appears at the top of `/blog`, on its own page at `/blog/<file-name>`, in the sitemap, in the RSS feed and on the homepage card.

```markdown
---
title: How I built this cozy corner
date: 2026-12-01
description: A short summary, shown on the homepage card. Use **bold** for emphasis.
topic: site          # any word or phrase, e.g. games, tech, life/philosophy
video: mV9yIRuBD9Y   # optional: one of your own YouTube video IDs
updated: 2026-12-05  # optional
draft: true          # optional: a draft is published nowhere
---

Write the post here in Markdown. Use `##` for headings (the title is the page's `# ` heading).
```

- **The slug is the file name.** `how-i-built-this.md` lives at `/blog/how-i-built-this`. Renaming a file breaks its links, and nothing redirects the old address. The names `page`, `topic` and `rss` are reserved.
- **Topics are free text.** The topic tabs and topic pages are built from the topics your published posts actually use, so a topic appears when its first post is published and disappears when it has none. Spellings that differ only by case or punctuation (`Life/Philosophy`, `life philosophy`) are one topic.
- **A missing title, date, description or topic fails the build** with a message naming the file, and the previous deployment stays live.
- **Video:** put the 11-character ID in `video`. The post shows it in a TV frame. A new video appears first as a plain "Watch on YouTube" screen; once the YouTube sync has captured its thumbnail and title (within about 10 minutes, or run the `youtube-sync` workflow by hand) the TV shows them.
- Try it with `npm run dev` and open `/blog`.

## How the latest video gets onto the page (YouTube sync)

A GitHub Actions workflow, `.github/workflows/youtube-sync.yml`, runs `scripts/youtube-sync.ts` about every 5 minutes. A separate Cloudflare Worker starts it (see "The sync timer" below), and the workflow's own cron `2-59/5 * * * *` is a backup: GitHub's scheduler ran it only 3–4 times a day.

1. It reads the channel's public RSS feed and picks the newest **long-form** upload. Shorts (links under `/shorts/`) are skipped.
2. It stores that video's thumbnail as `public/yt/<id>.jpg` and writes `src/data/youtube.json`. Once an hour it re-downloads the thumbnail to catch a replaced one, and it deletes thumbnails no longer used.
3. **Only if something changed**, it commits to `main` as `github-actions[bot]` with a `chore(youtube-sync): …` message. That push triggers the normal Cloudflare deploy, so a new video shows on the TV roughly 10–25 minutes after upload.
4. The site build reads only `src/data/youtube.json`. It never contacts YouTube, so a YouTube outage cannot fail or slow a deploy. If YouTube is down, the sync fails quietly and the last video stays up. If no video was ever captured, the TV shows a "Watch on YouTube" link.

Visitors' browsers never contact YouTube until they press play (the thumbnail is our own static file; the player loads from `youtube-nocookie.com` after a click).

**Start it by hand:** GitHub → Actions → `youtube-sync` → *Run workflow* on `main`. Or locally: `npm run sync`, then commit `src/data/youtube.json` and `public/yt/`. The log's first line shows the latest video ID.

**Read its commits:** they all start with `chore(youtube-sync)`. To hide them: `git log --invert-grep --grep='chore(youtube-sync)'`.

**If GitHub disables it:** GitHub turns scheduled workflows off after 60 days with no repository activity. The workflow guards against this: when the newest commit is more than 45 days old, a run adds one empty commit (`scripts/keepalive.sh`). If it was switched off anyway, open Actions → `youtube-sync` → *Enable workflow*, then run it once.

### The sync timer

`worker/sync-trigger.ts` is a tiny Cloudflare Worker, `baawastaken-sync-trigger`, separate from the site (config: `worker/wrangler.jsonc`). Its cron fires at minutes 2, 7, 12, … 57 and asks GitHub to run `youtube-sync` on `main`. It has no URL and no routes, so visitors can never run it; the site itself stays pure static files. It uses 288 of the free plan's 100,000 daily Worker invocations.

- **Deploy it by hand.** Cloudflare's Git build only deploys the site, so after changing anything in `worker/`, run `npx wrangler deploy -c worker/wrangler.jsonc`.
- **Its token.** It needs `GITHUB_DISPATCH_TOKEN`: a fine-grained GitHub token for this repository only, with *Actions: Read and write*. Set it with `npx wrangler secret put GITHUB_DISPATCH_TOKEN -c worker/wrangler.jsonc`.
- **Renewing the token.** Fine-grained tokens expire. Before that date, create a new one the same way and run the `secret put` command again (no redeploy needed).
- **What an expired token looks like.** In `gh run list --workflow youtube-sync`, the `workflow_dispatch` runs stop and only occasional `schedule` runs appear. In Cloudflare → Workers & Pages → `baawastaken-sync-trigger` → Logs, each tick shows `sync-trigger: GitHub responded 401 (token expired or revoked?)`.

**Later, if you need code per request** (view counts, likes), add it under `/api/*` only: put `main` back in the site's `wrangler.jsonc` with `run_worker_first: ["/api/*"]`. That Worker also receives every URL that matches no file, so its `fetch` handler must serve the 404 page for anything outside `/api/*`. No page may depend on it to render.

## Deploying

Cloudflare builds and deploys every push to `main` (Workers Builds: build `npm run build`, deploy `npx wrangler deploy`), including the sync bot's commits. The deploy is static assets only. A failed build leaves the previous version live.

**To roll back**, open Cloudflare → Workers & Pages → `baawastaken` → Deployments, pick an earlier version and roll back to it. Or revert the commit on `main`.

The domain setup (custom domains, the `www` redirect, HTTPS) is done once in the Cloudflare dashboard and is not in this repo.

## Game pages (Videos)

Each game the channel covers has a page at `/videos/<slug>` (the file name), listing every part in order from a YouTube playlist, and `/videos` lists all games.

**Add a game:**

1. On YouTube, make a **public** playlist with the game's long-form episodes in order. Playlist order is episode order.
2. Add `src/content/games/<slug>.md`:

   ```markdown
   ---
   name: Replaced
   playlistId: PLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   # the list= part of the playlist URL
   order: 1                                          # optional: tab order, lower first
   ---

   Two or three sentences about the game. This is the intro on the page.
   ```

3. Push to `main`. The page, its tab, its overview entry and its sitemap entry appear after the deploy. Until the next sync has read the playlist, the page says the first episode is coming soon.

A missing `name` or a bad `playlistId` fails the build with a message naming the file.

**How fast pages update:** the YouTube sync (above) also reads every playlist with the YouTube Data API on each run, about every 5 minutes, and commits when something changed. A video added to or reordered in a playlist shows up after that commit deploys, typically 10–25 minutes. Private and deleted videos are left out. The build itself never contacts YouTube.

**The API key:** the sync needs a YouTube Data API v3 key in the `YOUTUBE_API_KEY` GitHub Actions secret (repository → Settings → Secrets and variables → Actions). It exists nowhere else: not in the repo, the snapshot, the deployed site or the logs. Without it the sync fails and names the problem, and the site keeps its last version.

**Run the sync locally:** copy `.env.example` to `.env` (git-ignored), put the key after `YOUTUBE_API_KEY=`, then `npm run sync` and commit `src/data/youtube.json` and `public/yt/`. The `.env` file is only for local runs: the scheduled sync on GitHub still needs the Actions secret.

**Rotate the key:** in Google Cloud → APIs & Services → Credentials, create a new key restricted to *YouTube Data API v3*, put it in the `YOUTUBE_API_KEY` secret (replacing the old value), run the `youtube-sync` workflow once to confirm it succeeds, then delete the old key.

**Try it locally without YouTube:** `GAMES_DIR=tests/fixtures/games YOUTUBE_SNAPSHOT=tests/fixtures/games-snapshot.json npm run dev` serves fixture games.

## Project layout

```
src/pages/        index (the home page), 404, og (the share image's source)
src/components/   Header, Shelf, LinkTile, LatestVideoTV, ContactCard, Room, ...
src/sprites/      pixel art as text
src/data/         links and site text
src/styles/       tokens.css, base.css, motion.css
src/lib/youtube/ feed, playlist and snapshot code (shared by the build and the sync)
src/content/games/ one Markdown file per game (name, playlist, intro)
scripts/          YouTube sync, keep-alive, avatar and share-image generators
worker/           the sync timer Worker (separate from the site; worker/wrangler.jsonc)
.github/          the youtube-sync workflow
public/           favicons, share image, _headers, robots.txt, yt/ (synced thumbnails)
tests/            unit tests; tests/e2e drives a real browser
openspec/         the plan this site was built from
```

## Motion and accessibility

Everything that moves (twinkling lights, steam, the pendulum, the cat's tail, a drifting cloud) uses stepped animation so it moves in whole pixels, and all of it stops when a visitor's device asks for reduced motion. Decorations are hidden from screen readers; every control has a visible focus outline; the page is checked with axe at phone, tablet and desktop widths.
