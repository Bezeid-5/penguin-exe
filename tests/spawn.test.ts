import { describe, expect, it } from 'vitest';
import { spawnPoint } from '../src/world/spawn';

const box = { w: 21, h: 41 };
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe('spawnPoint', () => {
  it('keeps the usual spot when it is free', () => {
    const footer = { x: 0, y: 1000, w: 400, h: 10 };
    const p = spawnPoint([footer], [], box, 2000);
    expect(p).toEqual({ x: 40, y: 1000 - 41 - 1, platform: footer });
  });

  it('never starts inside a solid sitting just above the platform (form buttons at 390 px)', () => {
    const footer = { x: 0, y: 2052, w: 375, h: 10 };
    const send = { x: 16, y: 1998, w: 103, h: 43 };
    const clear = { x: 127, y: 1998, w: 96, h: 43 };
    const p = spawnPoint([footer], [send, clear], box, 3000);
    const body = { x: p.x, y: p.y, w: box.w, h: box.h };
    expect(overlaps(body, send)).toBe(false);
    expect(overlaps(body, clear)).toBe(false);
    expect(p.platform).toBe(footer);
  });

  it('moves up to the next platform when the lowest one has no room', () => {
    const low = { x: 0, y: 500, w: 100, h: 10 };
    const lid = { x: 0, y: 470, w: 100, h: 20 };
    const high = { x: 0, y: 300, w: 300, h: 10 };
    const p = spawnPoint([low, high], [lid], box, 1000);
    expect(p.platform).toBe(high);
  });

  it('ignores platforms below the limit', () => {
    const below = { x: 0, y: 900, w: 300, h: 10 };
    const ok = { x: 0, y: 700, w: 300, h: 10 };
    expect(spawnPoint([below, ok], [], box, 800).platform).toBe(ok);
  });
});
