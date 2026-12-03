import { describe, expect, it } from 'vitest';
import { hGap, median } from '../src/geom';
import { buildLedges, reachesGoal, type ReachParams } from '../src/world/reach';
import { mergeLines } from '../src/world/scanner';
import { parseLineHeight, penguinHeight } from '../src/world/sizing';

const P: ReachParams = {
  maxUp: 100,
  maxSide: 80,
  ledgeWidth: 60,
  ledgeHeight: 8,
  targetX: 300,
  pageWidth: 1000,
};
const plat = (x: number, y: number, w = 400) => ({ x, y, w, h: 10 });

/** True if the goal can be reached from every platform (same graph model as the game). */
function allClimbable(platforms: { x: number; y: number; w: number; h: number }[], targetTop: number): boolean {
  return reachesGoal(platforms, targetTop, P).size === platforms.length;
}

describe('buildLedges', () => {
  it('adds nothing when every gap is small', () => {
    const ps = [plat(100, 0), plat(100, 80), plat(100, 160)];
    expect(buildLedges(ps, 0, P)).toEqual([]);
  });

  it('bridges a tall gap with a chain of ledges', () => {
    const ps = [plat(100, 0), plat(100, 400)];
    const ledges = buildLedges(ps, 0, P);
    expect(ledges.length).toBeGreaterThanOrEqual(4);
    expect(allClimbable([...ps, ...ledges], 0)).toBe(true);
  });

  it('bridges a horizontal gap too wide to jump', () => {
    const ps = [plat(0, 0, 100), plat(600, 50, 100)];
    const ledges = buildLedges(ps, 0, P);
    expect(allClimbable([...ps, ...ledges], 0)).toBe(true);
  });

  it('keeps ledges inside the page and leaning toward the target', () => {
    const ps = [plat(0, 0, 1000), plat(0, 500, 1000)];
    for (const l of buildLedges(ps, 0, P)) {
      expect(l.x).toBeGreaterThanOrEqual(0);
      expect(l.x + l.w).toBeLessThanOrEqual(1000);
      expect(l.x).toBe(P.targetX - P.ledgeWidth / 2);
    }
  });

  it('uses as few ledges as the gap needs, between the two platforms', () => {
    // 180 px gap, reach 100: one ledge in the middle, next to the upper platform.
    const tall = [plat(500, 0, 100), plat(0, 180, 1000)];
    const l2 = buildLedges(tall, 0, P);
    expect(l2).toHaveLength(1);
    expect(l2[0]!.y).toBe(90);
    expect(hGap(l2[0]!, tall[0]!)).toBeLessThanOrEqual(P.maxSide);
  });

  it('needs no ledge where a ladder leads up', () => {
    const ps = [plat(100, 0), plat(100, 400)];
    const ladder = { x: 100, y: 0, w: 40, h: 400 };
    expect(buildLedges(ps, 0, P, [ladder])).toEqual([]);
  });

  it('needs no ledge where a block side can be wall-jumped', () => {
    const ps = [plat(100, 0), plat(100, 400)];
    const wallSide = { x: 98, y: 0, w: 4, h: 400 };
    expect(buildLedges(ps, 0, P, [wallSide])).toEqual([]);
  });

  it('lets a row of stuck platforms share one chain (moves across count)', () => {
    // Three cards side by side, 40 px apart, 300 px below the goal: one chain
    // of 3 ledges (steps of 90 px) for all of them, not 3 chains.
    const goal = plat(0, 0, 1000);
    const cards = [plat(0, 300, 300), plat(340, 300, 300), plat(680, 300, 300)];
    const ledges = buildLedges([goal, ...cards], 0, P);
    expect(ledges).toHaveLength(3);
    expect(allClimbable([goal, ...cards, ...ledges], 0)).toBe(true);
  });

  it('ignores platforms above the target', () => {
    expect(buildLedges([plat(0, -500), plat(0, 0)], 0, P)).toEqual([]);
  });
});

describe('buildLedges avoid', () => {
  const overlapsAny = (l: { x: number; y: number; w: number; h: number }, rs: { x: number; y: number; w: number; h: number }[]) =>
    rs.some((r) => l.x < r.x + r.w && l.x + l.w > r.x && l.y < r.y + r.h && l.y + l.h > r.y);

  it('moves a ledge off a block it would cover, when there is room', () => {
    const ps = [plat(100, 0), plat(100, 200)];
    const block = { x: 250, y: 60, w: 120, h: 80 };
    const without = buildLedges(ps, 0, P);
    expect(overlapsAny(without[0]!, [block])).toBe(true);
    const ledges = buildLedges(ps, 0, { ...P, avoid: [block] });
    expect(ledges.length).toBe(without.length);
    expect(ledges.some((l) => overlapsAny(l, [block]))).toBe(false);
    expect(allClimbable([...ps, ...ledges], 0)).toBe(true);
  });

  it('keeps the ledge in place when nowhere is free (reachability first)', () => {
    const ps = [plat(100, 0), plat(100, 200)];
    const wall = { x: -500, y: 60, w: 2000, h: 80 };
    const ledges = buildLedges(ps, 0, { ...P, avoid: [wall] });
    expect(allClimbable([...ps, ...ledges], 0)).toBe(true);
  });
});

describe('mergeLines', () => {
  it('joins the pieces of one visual line of the same block (text split by a link)', () => {
    const merged = mergeLines([
      { key: 1, x: 0, y: 100, w: 50, h: 20 },
      { key: 1, x: 52, y: 101, w: 40, h: 20 },
      { key: 1, x: 95, y: 100, w: 60, h: 20 },
    ]);
    expect(merged).toEqual([{ key: 1, x: 0, y: 100, w: 155, h: 21 }]);
  });

  it('keeps separate lines, separate blocks and far-apart pieces apart', () => {
    const merged = mergeLines([
      { key: 1, x: 0, y: 100, w: 50, h: 20 },
      { key: 1, x: 0, y: 127, w: 50, h: 20 }, // next line
      { key: 2, x: 52, y: 100, w: 50, h: 20 }, // other block
      { key: 1, x: 300, y: 100, w: 50, h: 20 }, // same line, far away (column)
    ]);
    expect(merged).toHaveLength(4);
  });
});

describe('sizing', () => {
  it('parses px, unitless and normal line-heights', () => {
    expect(parseLineHeight('27.2px', '17px')).toBeCloseTo(27.2);
    expect(parseLineHeight('1.5', '20px')).toBe(30);
    expect(parseLineHeight('normal', '20px')).toBe(24);
  });

  it('sizes the penguin at 1.5 × median line-height, clamped', () => {
    expect(penguinHeight([20, 27, 30])).toBe(41);
    expect(penguinHeight([10])).toBe(24);
    expect(penguinHeight([100])).toBe(64);
    expect(penguinHeight([])).toBe(36);
  });

  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
