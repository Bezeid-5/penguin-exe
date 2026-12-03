/**
 * Game tuning. Lengths are in units of H, the penguin's height in px, which
 * itself follows the page's line-height (see world/sizing.ts and
 * docs/DESIGN.md, amendment 4). Times are in seconds.
 */
export const PHYS = {
  /** Sprite width / height. */
  aspect: 0.8,
  /** Hitbox inset on each side, as a fraction of the sprite width. */
  hitboxInset: 0.18,
  maxSpeed: 7, // H/s
  groundAccel: 45, // H/s²
  groundDecel: 40, // H/s²
  /** Deceleration multiplier on frozen (icy) elements: the penguin slides. */
  iceDecelFactor: 0.3,
  airAccel: 30, // H/s²
  airDecel: 8, // H/s²
  gravity: 60, // H/s²
  /** Extra gravity multiplier while rising with the jump key released (short hops). */
  jumpCutGravity: 2.2,
  jumpHeight: 3.6, // H
  maxFall: 24, // H/s
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  dropThroughTime: 0.25,
  /** Extra height of the mid-air wing flap (once per jump). */
  flapHeight: 1.4, // H
  /** Wall jump: share of the full jump speed, and push away from the wall. */
  wallJumpFactor: 0.85,
  wallKick: 3.5, // H/s
  /** Fall speed while holding toward a wall. */
  wallSlide: 3, // H/s
  climbSpeed: 4, // H/s
  climbSideSpeed: 2.5, // H/s
} as const;

/** Share of the full jump height used when checking that platforms can be reached. */
export const REACH_SAFETY = 0.8;
/** Max horizontal gap (in H) the penguin is expected to jump across. */
export const REACH_SIDE = 2.5;

export const FISH_COUNT = 8;

/** Penguin height bounds (px). */
export const MIN_HEIGHT = 24;
export const MAX_HEIGHT = 64;
/** Penguin height / median line-height. */
export const HEIGHT_PER_LINE = 1.5;

export function jumpVelocity(H: number): number {
  return Math.sqrt(2 * PHYS.gravity * H * PHYS.jumpHeight * H);
}

export function flapVelocity(H: number): number {
  return Math.sqrt(2 * PHYS.gravity * H * PHYS.flapHeight * H);
}

/** Height (px) the reach checks assume the penguin can climb: jump + flap, with margin. */
export function reachUp(H: number): number {
  return (PHYS.jumpHeight + PHYS.flapHeight) * H * REACH_SAFETY;
}

/** Shortest side of a block (in H) that the penguin can cling to and wall-jump from. */
export const WALL_MIN_HEIGHT = 1.5;
