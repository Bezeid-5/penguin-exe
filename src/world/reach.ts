import { clamp, hGap, type Rect } from '../geom';

export interface ReachParams {
  /** Highest climb (px) between two platform tops: jump + wing flap, with margin. */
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
 * True if the penguin can go from platform `a` to platform `b` directly:
 * - up: `b` higher by at most `maxUp`, at most `maxSide` away sideways;
 * - across or down: `b` at the same height or lower, at most `maxSide` away
 *   (jump across a gap, or walk off and fall);
 * - by a climbable column (ladder, or the side of a block for wall jumps)
 *   next to `a`, whose top `b` is near.
 */
export function canReach(a: Rect, b: Rect, p: ReachParams, columns: readonly Rect[] = []): boolean {
  if (a === b) return false;
  const side = hGap(a, b);
  if (b.y >= a.y - 2) return side <= p.maxSide;
  if (a.y - b.y <= p.maxUp && side <= p.maxSide) return true;
  return columns.some(
    (c) =>
      hGap(a, c) <= p.maxSide &&
      c.y < a.y - 2 &&
      c.y + c.h >= a.y - p.maxUp &&
      b.y >= c.y - p.maxUp &&
      hGap(b, c) <= p.maxSide,
  );
}

/** Platforms from which the goal (platforms at or above `targetTop`) can be reached. */
export function reachesGoal(
  platforms: readonly Rect[],
  targetTop: number,
  p: ReachParams,
  columns: readonly Rect[] = [],
): Set<Rect> {
  const good = new Set<Rect>(platforms.filter((r) => r.y <= targetTop + 1));
  grow(platforms, good, p, columns);
  return good;
}

function grow(all: readonly Rect[], good: Set<Rect>, p: ReachParams, columns: readonly Rect[]): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of all) {
      if (good.has(a)) continue;
      for (const b of good) {
        if (canReach(a, b, p, columns)) {
          good.add(a);
          changed = true;
          break;
        }
      }
    }
  }
}

/**
 * Last-resort fallback that keeps the goal reachable from anywhere on the page.
 *
 * The page is a graph of platforms (see canReach): moves up, across, down,
 * and along ladders and block sides (wall jumps). Platforms that cannot reach
 * the goal get ice ledges, cheapest repair first: the stuck platform and the
 * already-good platform above it that need the fewest ledges between them.
 * After each repair, platforms that can now reach the new ledges count as
 * fixed too, so one chain serves a whole row of cards. The ledges are drawn by
 * the game; the page is not changed.
 *
 * Only `x`, `y` (the top) and `w` of each platform are used.
 */
export function buildLedges(
  platforms: readonly Rect[],
  targetTop: number,
  p: ReachParams,
  columns: readonly Rect[] = [],
  maxLedges = 300,
): Rect[] {
  const all: Rect[] = [...platforms];
  const ledges: Rect[] = [];
  const good = reachesGoal(all, targetTop, p, columns);
  // maxUp already keeps a safety margin (REACH_SAFETY): ledges use it whole.
  const step = p.maxUp * 0.98;

  while (ledges.length < maxLedges) {
    const bad = all.filter((a) => !good.has(a));
    if (bad.length === 0) break;

    // Cheapest vertical chain from a stuck platform to a good one above it.
    let best: { from: Rect; to: Rect; count: number } | null = null;
    for (const from of bad) {
      for (const to of good) {
        if (to.y >= from.y - 2 || hGap(from, to) > p.maxSide) continue;
        const gap = from.y - Math.max(to.y, targetTop);
        const count = Math.max(1, Math.ceil(gap / step) - 1);
        if (!best || count < best.count || (count === best.count && from.y < best.from.y)) {
          best = { from, to, count };
        }
      }
    }

    if (best) {
      const { from, to, count } = best;
      const gap = from.y - Math.max(to.y, targetTop);
      const { x, lo, hi } = ledgeX(from, to, p);
      for (let i = 1; i <= count && ledges.length < maxLedges; i++) {
        const y = from.y - (gap * i) / (count + 1);
        const ledge: Rect = { x: freeX(x, y, lo, hi, p), y, w: p.ledgeWidth, h: p.ledgeHeight };
        ledges.push(ledge);
        all.push(ledge);
      }
    } else {
      // Every good platform above is too far sideways: one step toward the
      // nearest one, a little higher, from the highest stuck platform.
      const from = bad.reduce((m, a) => (a.y < m.y ? a : m));
      const above = [...good].filter((q) => q.y < from.y - 2);
      const to = above.sort((a, b) => hGap(from, a) - hGap(from, b))[0];
      const w = p.ledgeWidth;
      const sideways = to ? (to.x + to.w / 2 < from.x + from.w / 2 ? -1 : 1) : p.targetX < from.x ? -1 : 1;
      const rawX = sideways < 0 ? from.x - p.maxSide * 0.8 - w : from.x + from.w + p.maxSide * 0.8;
      const gap = to ? from.y - Math.max(to.y, targetTop) : p.maxUp;
      const y = from.y - Math.min(step, Math.max(gap / 2, 4));
      const x0 = clamp(rawX, 0, Math.max(0, p.pageWidth - w));
      const ledge: Rect = { x: freeX(x0, y, x0 - p.maxSide * 0.4, x0 + p.maxSide * 0.4, p), y, w, h: p.ledgeHeight };
      ledges.push(ledge);
      all.push(ledge);
    }
    grow(all, good, p, columns);
  }
  return ledges;
}

/**
 * x for a ledge reachable from `from` and from which `to` is reachable,
 * leaning toward targetX. Prefers a ledge that overlaps both platforms (half
 * the side reach), else any x within side reach of both, else within reach
 * of `from` only.
 */
function ledgeX(from: Rect, to: Rect | undefined, p: ReachParams): { x: number; lo: number; hi: number } {
  const w = p.ledgeWidth;
  /** x range of a ledge at most `side` px sideways of `r`. */
  const range = (r: Rect, side: number): [number, number] => [r.x - w - side, r.x + r.w + side];
  const near = (r: Rect): [number, number] => [r.x - p.maxSide / 2, r.x + r.w - w + p.maxSide / 2];
  let [lo, hi] = near(from);
  if (to) {
    for (const [[a1, b1], [a2, b2]] of [
      [near(from), near(to)],
      [range(from, p.maxSide * 0.95), range(to, p.maxSide * 0.95)],
    ] as const) {
      if (Math.max(a1, a2) <= Math.min(b1, b2)) {
        lo = Math.max(a1, a2);
        hi = Math.min(b1, b2);
        break;
      }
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
