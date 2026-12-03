import type { Rect } from '../geom';

/**
 * - platform: one-way, the penguin can jump up through it and land on top.
 * - solid: blocks from every side.
 */
export type ColliderKind = 'platform' | 'solid';

/** Key values below 0 are not page elements. */
export const KEY_BOUNDS = -1;
export const KEY_LEDGE = -2;

export interface Collider extends Rect {
  id: number;
  kind: ColliderKind;
  /** Index of the page element this collider comes from, or a KEY_* value. */
  key: number;
}

export interface Body extends Rect {
  vx: number;
  vy: number;
}

export interface MoveResult {
  ground: Collider | null;
  hitWall: boolean;
  hitCeiling: boolean;
}

/** Tolerance (px) for "was already above / beside" checks. */
const TOL = 1;
const NONE: ReadonlySet<number> = new Set();

/**
 * Moves the body by its velocity over dt, X axis first then Y, and resolves
 * collisions. Mutates `body`. `ignore` holds platform ids to fall through.
 */
export function moveBody(
  body: Body,
  dt: number,
  colliders: readonly Collider[],
  ignore: ReadonlySet<number> = NONE,
): MoveResult {
  const res: MoveResult = { ground: null, hitWall: false, hitCeiling: false };

  // X axis: only solids block sideways.
  const dx = body.vx * dt;
  if (dx !== 0) {
    let nx = body.x + dx;
    for (const c of colliders) {
      if (c.kind !== 'solid') continue;
      if (body.y + body.h <= c.y + TOL || body.y >= c.y + c.h - TOL) continue;
      if (dx > 0 && body.x + body.w <= c.x + TOL && nx + body.w > c.x) {
        nx = Math.min(nx, c.x - body.w);
        res.hitWall = true;
      } else if (dx < 0 && body.x >= c.x + c.w - TOL && nx < c.x + c.w) {
        nx = Math.max(nx, c.x + c.w);
        res.hitWall = true;
      }
    }
    body.x = nx;
    if (res.hitWall) body.vx = 0;
  }

  // Y axis.
  const dy = body.vy * dt;
  let ny = body.y + dy;
  if (dy >= 0) {
    const prevBottom = body.y + body.h;
    let best: Collider | null = null;
    for (const c of colliders) {
      if (c.kind === 'platform' && ignore.has(c.id)) continue;
      if (body.x + body.w <= c.x || body.x >= c.x + c.w) continue;
      if (prevBottom <= c.y + TOL && ny + body.h >= c.y && (!best || c.y < best.y)) best = c;
    }
    if (best) {
      ny = best.y - body.h;
      body.vy = 0;
      res.ground = best;
    }
  } else {
    const prevTop = body.y;
    for (const c of colliders) {
      if (c.kind !== 'solid') continue;
      if (body.x + body.w <= c.x || body.x >= c.x + c.w) continue;
      if (prevTop >= c.y + c.h - TOL && ny < c.y + c.h) {
        ny = Math.max(ny, c.y + c.h);
        body.vy = 0;
        res.hitCeiling = true;
      }
    }
  }
  body.y = ny;
  return res;
}
