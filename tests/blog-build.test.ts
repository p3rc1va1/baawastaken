import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { root } from './helpers';

// Builds the whole site against a folder of one bad post and checks the failure names the file.
const work = mkdtempSync(join(tmpdir(), 'blog-fixture-'));
// Astro moves build assets with rename(), which cannot cross devices, so output stays inside the repo.
const out = join(root, 'dist-test');
afterAll(() => {
  rmSync(work, { recursive: true, force: true });
  rmSync(out, { recursive: true, force: true });
});

function build(file: string, text: string) {
  const dir = join(work, file.replace(/\W/g, '-'));
  mkdirSync(dir);
  writeFileSync(join(dir, file), text);
  const r = spawnSync('npx', ['astro', 'build'], {
    env: { ...process.env, BLOG_DIR: dir, ASTRO_OUT_DIR: join(out, file.replace(/\W/g, '-')) },
    encoding: 'utf8',
    shell: false,
  });
  return { status: r.status, output: `${r.stdout}\n${r.stderr}` };
}

const frontmatter = (extra: string) => `---\n${extra}\n---\n\nBody.\n`;

describe('build-time validation of posts', () => {
  test('a post without a description fails the build and names the file and field', () => {
    const r = build('no-description.md', frontmatter('title: Hi\ndate: 2026-01-01\ntopic: tech'));
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('no-description.md');
    expect(r.output).toContain('description');
  }, 60_000);

  test('a reserved slug fails the build and names the file', () => {
    const r = build('rss.md', frontmatter('title: Hi\ndate: 2026-01-01\ndescription: d\ntopic: tech'));
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('rss.md');
    expect(r.output).toContain('reserved');
  }, 60_000);

  test('a valid post builds', () => {
    const r = build('fine.md', frontmatter('title: Hi\ndate: 2026-01-01\ndescription: d\ntopic: tech'));
    expect(r.status).toBe(0);
  }, 60_000);
});
