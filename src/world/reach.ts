import { clamp, hGap, type Rect } from '../geom';

export interface ReachParams {
  /** Highest climb (px) between two platform tops. */
  maxUp: number;
  /** Widest horizontal gap (px) between two platforms. */
  maxSide: number;
  ledgeWidth: number;
  ledgeHeight: number;
  /** Ledges lean toward this x (the goal) when they have a choice. */
  targetX: number;
  /** Page width: ledges stay inside [0, pageWidth]. */
  pageWidth: number;
  /** Areas a ledge should not cover (text, ignored blocks), when there is room elsewhere. */
  avoid?: readonly Rect[];
}

/**
 * Last-resort fallback that keeps the goal reachable from anywhere on the page.
 *
 * Every platform below `targetTop` must have a strictly higher platform within
 * jump reach, or a ladder it can climb. Where neither exists (a tall image, a
 * big margin), ice ledges are added between the stuck platform and the
 * nearest higher one, evenly spaced, placed where both can be reached.
 * Following "always a higher platform in reach" from any platform ends at the
 * goal's height. The ledges are drawn by the game; the page is not changed.
 *
 * Only `x`, `y` (the top) and `w` of each platform are used. Ladders are
 * climbable rects: any platform near a ladder can reach the ladder's top.
 */
export function buildLedges(
  platforms: readonly Rect[],
  targetTop: number,
  p: ReachParams,
  ladders: readonly Rect[] = [],
  maxLedges = 300,
): Rect[] {
  const all: Rect[] = [...platforms];
  const ledges: Rect[] = [];
  const queue: Rect[] = platforms.filter((r) => r.y > targetTop + 1);
  const step = p.maxUp * 0.9;

  while (queue.length > 0 && ledges.length < maxLedges) {
    const from = queue.pop()!;
    if (from.y <= targetTop + 1) continue;
    if (canClimb(from, all, ladders, p)) continue;

    // Nearest higher platform: closest sideways first, then lowest above.
    const above = all.filter((q) => q !== from && q.y < from.y - 2);
    above.sort((a, b) => hGap(from, a) - hGap(from, b) || b.y - a.y);
    const near = above.filter((q) => hGap(from, q) <= p.maxSide);
    const to = near.sort((a, b) => b.y - a.y)[0] ?? above[0];
    const toY = to ? Math.max(to.y, targetTop) : Math.max(targetTop, from.y - p.maxUp);

    const gap = from.y - toY;
    if (to && hGap(from, to) > p.maxSide) {
      // Too far sideways: one step toward it, a little higher.
      const w = p.ledgeWidth;
      const side = to.x + to.w / 2 < from.x + from.w / 2 ? -1 : 1;
      const x = side < 0 ? from.x - p.maxSide * 0.8 - w : from.x + from.w + p.maxSide * 0.8;
      const y = from.y - Math.min(step, Math.max(gap / 2, 4));
      const x0 = clamp(x, 0, Math.max(0, p.pageWidth - w));
      const ledge: Rect = { x: freeX(x0, y, x0 - p.maxSide * 0.4, x0 + p.maxSide * 0.4, p), y, w, h: p.ledgeHeight };
      ledges.push(ledge);
      all.push(ledge);
    } else {
      const count = Math.max(1, Math.ceil(gap / step) - 1);
      const { x, lo, hi } = ledgeX(from, to, p);
      for (let i = 1; i <= count && ledges.length < maxLedges; i++) {
        const y = from.y - (gap * i) / (count + 1);
        const ledge: Rect = { x: freeX(x, y, lo, hi, p), y, w: p.ledgeWidth, h: p.ledgeHeight };
        ledges.push(ledge);
        all.push(ledge);
      }
    }
    // The top ledge must itself lead somewhere: check it like any platform.
    queue.push(ledges[ledges.length - 1]!);
  }
  return ledges;
}

function canClimb(from: Rect, all: readonly Rect[], ladders: readonly Rect[], p: ReachParams): boolean {
  const byJump = all.some(
    (q) => q !== from && q.y < from.y - 2 && q.y >= from.y - p.maxUp && hGap(from, q) <= p.maxSide,
  );
  if (byJump) return true;
  // A ladder that starts at or below this platform's height (or within jump
  // reach above it) and ends higher.
  return ladders.some(
    (l) => hGap(from, l) <= p.maxSide && l.y < from.y - 2 && l.y + l.h >= from.y - p.maxUp,
  );
}

/** x for a ledge reachable from `from` and from which `to` is reachable, leaning toward targetX. */
function ledgeX(from: Rect, to: Rect | undefined, p: ReachParams): { x: number; lo: number; hi: number } {
  const w = p.ledgeWidth;
  let lo = from.x - p.maxSide / 2;
  let hi = from.x + from.w - w + p.maxSide / 2;
  if (to) {
    const lo2 = to.x - p.maxSide / 2;
    const hi2 = to.x + to.w - w + p.maxSide / 2;
    if (Math.max(lo, lo2) <= Math.min(hi, hi2)) {
      lo = Math.max(lo, lo2);
      hi = Math.min(hi, hi2);
    }
  }
  const max = Math.max(0, p.pageWidth - w);
  return { x: clamp(clamp(p.targetX - w / 2, lo, hi), 0, max), lo: clamp(lo, 0, max), hi: clamp(hi, 0, max) };
}

/**
 * The x in [lo, hi] closest to `x` where a ledge at height `y` covers none of
 * `p.avoid`. Keeps `x` if there is no such place: reachability comes first.
 */
function freeX(x: number, y: number, lo: number, hi: number, p: ReachParams): number {
  const avoid = p.avoid;
  if (!avoid?.length) return x;
  const w = p.ledgeWidth;
  const pad = 4;
  const hits = avoid.filter((a) => y + p.ledgeHeight + pad > a.y && y - pad < a.y + a.h);
  const free = (cx: number): boolean => !hits.some((a) => cx < a.x + a.w + pad && cx + w + pad > a.x);
  if (free(x)) return x;
  // Candidates: just left or right of each obstacle, nearest first.
  const cands = hits
    .flatMap((a) => [a.x - w - pad, a.x + a.w + pad])
    .filter((c) => c >= Math.min(lo, hi) && c <= Math.max(lo, hi) && free(c))
    .sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
  return cands[0] ?? x;
}
