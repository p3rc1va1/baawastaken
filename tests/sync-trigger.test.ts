import { describe, expect, test, vi } from 'vitest';
import { dispatchSync, dispatchUrl } from '../worker/dispatch';
import worker from '../worker/sync-trigger';

const TOKEN = 'github_pat_SECRET123';

function setup(response: Response | Error) {
  const fetchFn = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  const logs: string[] = [];
  return { fetchFn, logs, log: (m: string) => logs.push(m) };
}

describe('sync trigger', () => {
  test('dispatches youtube-sync on main with the token, and a 204 counts as success', async () => {
    const { fetchFn, logs, log } = setup(new Response(null, { status: 204 }));
    expect(await dispatchSync({ GITHUB_DISPATCH_TOKEN: TOKEN }, fetchFn, log)).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe('https://api.github.com/repos/p3rc1va1/baawastaken/actions/workflows/youtube-sync.yml/dispatches');
    expect(url).toBe(dispatchUrl());
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ ref: 'main' });
    const h = init.headers as Record<string, string>;
    expect(h['Authorization']).toBe(`Bearer ${TOKEN}`);
    expect(h['Accept']).toBe('application/vnd.github+json');
    expect(h['User-Agent']).toBeTruthy();
    expect(logs).toEqual([]);
  });

  test('a 401 is logged with a hint and without the token, and does not throw', async () => {
    const { fetchFn, logs, log } = setup(new Response(`{"message":"Bad credentials ${TOKEN}"}`, { status: 401 }));
    expect(await dispatchSync({ GITHUB_DISPATCH_TOKEN: TOKEN }, fetchFn, log)).toBe(false);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('401');
    expect(logs[0]).toContain('expired');
    expect(logs.join()).not.toContain(TOKEN);
  });

  test('a network error is logged without the token, and does not throw', async () => {
    const { fetchFn, logs, log } = setup(new TypeError(`fetch failed for ${TOKEN}`));
    expect(await dispatchSync({ GITHUB_DISPATCH_TOKEN: TOKEN }, fetchFn, log)).toBe(false);
    expect(logs[0]).toContain('could not reach GitHub');
    expect(logs.join()).not.toContain(TOKEN);
  });

  test('a missing token is logged and nothing is called', async () => {
    const { fetchFn, logs, log } = setup(new Response(null, { status: 204 }));
    expect(await dispatchSync({}, fetchFn, log)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logs[0]).toContain('GITHUB_DISPATCH_TOKEN');
  });

  test('the Worker handles only the cron: no fetch handler, and scheduled hands the dispatch to waitUntil', async () => {
    expect(Object.keys(worker)).toEqual(['scheduled']);
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    const pending: Promise<unknown>[] = [];
    worker.scheduled({}, { GITHUB_DISPATCH_TOKEN: TOKEN }, { waitUntil: (p) => pending.push(p) });
    expect(pending).toHaveLength(1);
    await expect(pending[0]).resolves.toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
