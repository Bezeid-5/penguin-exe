import { clamp, hGap, type Rect } from '../geom';

export interface ReachParams {
  /** Highest climb (px) between two platform tops. */
  maxUp: number;
  /** Widest horizontal gap (px) between two platforms. */
  maxSide: number;
  ledgeWidth: number;
  ledgeHeight: number;
  /** Ledges lean toward this x (the goal), so the way up leads somewhere useful. */
  targetX: number;
  /** Page width: ledges stay inside [0, pageWidth]. */
  pageWidth: number;
}

/**
 * Makes the goal reachable from anywhere on the page.
 *
 * Every platform below `targetTop` must have a strictly higher platform within
 * jump reach. Where none exists (a tall image, a big margin), an ice ledge is
 * added between them, and the ledge itself is checked the same way. Following
 * "always a higher platform in reach" from any platform ends at the goal's
 * height. The ledges are drawn by the game; the page is not changed.
 *
 * Only `x`, `y` (the top) and `w` of each platform are used.
 */
export function buildLedges(
  platforms: readonly Rect[],
  targetTop: number,
  p: ReachParams,
  maxLedges = 300,
): Rect[] {
  const all: Rect[] = [...platforms];
  const ledges: Rect[] = [];
  const queue: Rect[] = platforms.filter((r) => r.y > targetTop + 1);

  while (queue.length > 0 && ledges.length < maxLedges) {
    const from = queue.pop()!;
    if (from.y <= targetTop + 1) continue;
    const reachable = all.some(
      (q) => q !== from && q.y < from.y - 2 && q.y >= from.y - p.maxUp && hGap(from, q) <= p.maxSide,
    );
    if (reachable) continue;

    const x = clamp(
      clamp(p.targetX - p.ledgeWidth / 2, from.x - p.maxSide / 2, from.x + from.w - p.ledgeWidth + p.maxSide / 2),
      0,
      Math.max(0, p.pageWidth - p.ledgeWidth),
    );
    const ledge: Rect = {
      x,
      y: Math.max(targetTop, from.y - p.maxUp * 0.75),
      w: p.ledgeWidth,
      h: p.ledgeHeight,
    };
    ledges.push(ledge);
    all.push(ledge);
    queue.push(ledge);
  }
  return ledges;
}
