import { overlaps, type Rect } from '../geom';

/**
 * Where the penguin starts: on the lowest platform above `limit`, near its
 * left end, in a spot where its body fits. On a narrow screen, form buttons
 * can sit a few px above the footer: the spot moves along the platform, then
 * to the next platform up, so the penguin never starts inside a block.
 */
export interface Spawn {
  /** Top-left of the body, 1 px above the platform. */
  x: number;
  y: number;
  platform: Rect | undefined;
}

export function spawnPoint(
  platforms: readonly Rect[],
  solids: readonly Rect[],
  box: { w: number; h: number },
  limit: number,
): Spawn {
  const candidates = platforms.filter((p) => p.y <= limit).sort((a, b) => b.y - a.y);
  const fits = (x: number, y: number, p: Rect): boolean => {
    const body = { x, y, w: box.w, h: box.h };
    return !solids.some((s) => s !== p && overlaps(body, s));
  };
  for (const p of candidates) {
    const y = p.y - box.h - 1;
    const first = p.x + Math.min(p.w * 0.1, 40);
    const last = p.x + p.w - box.w;
    for (let x = first; x <= last; x += box.w / 2) {
      if (fits(x, y, p)) return { x, y, platform: p };
    }
  }
  // Nothing above the limit with room: the first candidate, else the lowest platform.
  const p = candidates[0] ?? [...platforms].sort((a, b) => b.y - a.y)[0];
  const x = p ? p.x + Math.min(p.w * 0.1, 40) : 40;
  return { x, y: (p?.y ?? 0) - box.h - 1, platform: p };
}
