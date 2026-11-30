/**
 * The YouTube sync timer: a Cloudflare Worker separate from the site (worker/wrangler.jsonc), with a
 * cron trigger only. It has no routes, no workers.dev URL and no fetch handler, so no request ever runs
 * it, and the site stays pure static files. Every 5 minutes it starts the youtube-sync workflow.
 *
 * Only the default export lives here; helpers are in dispatch.ts (the Workers runtime treats other
 * named exports of the entry module as entrypoints).
 */
import { dispatchSync, type Env } from './dispatch';

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  scheduled(_controller: unknown, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(dispatchSync(env));
  },
};
