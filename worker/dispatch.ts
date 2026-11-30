/**
 * Starts the youtube-sync GitHub Actions workflow through GitHub's API. GitHub's own scheduler runs a
 * 5-minute cron only a few times a day, so a Cloudflare cron trigger (worker/sync-trigger.ts) calls this
 * instead. The workflow's own schedule stays as a slower backup.
 */

export const REPO = 'p3rc1va1/baawastaken';
export const WORKFLOW = 'youtube-sync.yml';

export const dispatchUrl = (repo = REPO, workflow = WORKFLOW) =>
  `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`;

export interface Env {
  /** Fine-grained GitHub token: this repo only, Actions read and write. A Cloudflare secret. */
  GITHUB_DISPATCH_TOKEN?: string;
}

/**
 * Asks GitHub to run the workflow on main. Never throws: a failure is logged (status and GitHub's
 * message, never the token) and the backup schedule keeps the sync going. Returns whether it worked.
 */
export async function dispatchSync(env: Env, fetchFn: typeof fetch = fetch, log: (msg: string) => void = console.error): Promise<boolean> {
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    log('sync-trigger: GITHUB_DISPATCH_TOKEN is not set; run `npx wrangler secret put GITHUB_DISPATCH_TOKEN -c worker/wrangler.jsonc`');
    return false;
  }
  try {
    const res = await fetchFn(dispatchUrl(), {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'baawastaken-sync-trigger',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    if (res.status === 204 || res.ok) return true;
    const detail = (await res.text().catch(() => '')).replaceAll(token, '***').slice(0, 300);
    log(`sync-trigger: GitHub responded ${res.status}${res.status === 401 ? ' (token expired or revoked?)' : ''}: ${detail}`);
    return false;
  } catch (error) {
    log(`sync-trigger: could not reach GitHub: ${String((error as Error).message ?? error).replaceAll(token, '***')}`);
    return false;
  }
}
