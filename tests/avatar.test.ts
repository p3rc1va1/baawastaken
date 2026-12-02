import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { readPixelArt } from '../scripts/avatar-lib';
import { root } from './helpers';

// The committed avatar is the pixel drawing blown up 25× (800×800); everything else derives from it.
const SOURCE = `${root}src/assets/avatar-32.png`;

describe('avatar', () => {
  // The avatar was replaced by hand with a finished 800×800 drawing and media/ was removed, so the
  // favicons are no longer generated from it (npm run avatar needs its old source image).
  test('the avatar is a square image, drawn 25× the 32px grid it is shown from', async () => {
    const meta = await sharp(SOURCE).metadata();
    expect([meta.width, meta.height]).toEqual([800, 800]);
  });

  test('favicon SVG is small and crisp', () => {
    const svg = readFileSync(`${root}public/favicon.svg`, 'utf8');
    expect(svg).toContain('viewBox="0 0 32 32"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg.length).toBeLessThan(10_000);
  });

  test('PNG favicon and touch icon have the right sizes', async () => {
    const fav = await sharp(`${root}public/favicon-32.png`).metadata();
    const touch = await sharp(`${root}public/apple-touch-icon.png`).metadata();
    expect([fav.width, fav.height]).toEqual([32, 32]);
    expect([touch.width, touch.height]).toEqual([180, 180]);
  });

  test('a source that is not an exact pixel grid is rejected', async () => {
    const noisy = await sharp({ create: { width: 50, height: 50, channels: 4, background: '#000000' } })
      .composite([{ input: Buffer.from([255, 255, 255, 255]), raw: { width: 1, height: 1, channels: 4 }, left: 3, top: 3 }])
      .png()
      .toBuffer();
    const tmp = `${root}node_modules/.tmp-noisy.png`;
    await sharp(noisy).toFile(tmp);
    await expect(readPixelArt(tmp, 25)).rejects.toThrow(/not one flat colour/);
  });
});
