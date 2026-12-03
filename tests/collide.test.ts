import { describe, expect, it } from 'vitest';
import { moveBody, type Body, type Collider } from '../src/physics/collide';

const body = (x: number, y: number, vx = 0, vy = 0): Body => ({ x, y, w: 20, h: 40, vx, vy });
const platform = (id: number, x: number, y: number, w = 200, h = 20): Collider => ({ id, kind: 'platform', key: 0, x, y, w, h });
const solid = (id: number, x: number, y: number, w: number, h: number): Collider => ({ id, kind: 'solid', key: 0, x, y, w, h });

describe('moveBody', () => {
  it('lands on a one-way platform from above', () => {
    const b = body(50, 50, 0, 600); // bottom at 90, moving 10 px per 1/60 s
    const r = moveBody(b, 1 / 60, [platform(1, 0, 95)]);
    expect(r.ground?.id).toBe(1);
    expect(b.y + b.h).toBe(95);
    expect(b.vy).toBe(0);
  });

  it('does not tunnel through a platform at high speed', () => {
    const b = body(50, 0, 0, 6000); // 100 px in one step
    const r = moveBody(b, 1 / 60, [platform(1, 0, 60, 200, 2)]);
    expect(r.ground?.id).toBe(1);
    expect(b.y + b.h).toBe(60);
  });

  it('lets the body jump up through a one-way platform', () => {
    const b = body(50, 100, 0, -600);
    const r = moveBody(b, 1 / 60, [platform(1, 0, 95)]);
    expect(r.ground).toBeNull();
    expect(r.hitCeiling).toBe(false);
    expect(b.y).toBeCloseTo(90);
  });

  it('falls through an ignored platform (drop-through)', () => {
    const b = body(50, 55, 0, 60);
    const r = moveBody(b, 1 / 60, [platform(1, 0, 95)], new Set([1]));
    expect(r.ground).toBeNull();
  });

  it('keeps standing on a platform under gravity', () => {
    const b = body(50, 55, 0, 1); // bottom exactly on the platform top
    const r = moveBody(b, 1 / 60, [platform(1, 0, 95)]);
    expect(r.ground?.id).toBe(1);
    expect(b.y).toBe(55);
  });

  it('stops against a solid wall', () => {
    const b = body(0, 0, 600, 0);
    const r = moveBody(b, 1 / 60, [solid(1, 25, -100, 50, 300)]);
    expect(r.hitWall).toBe(true);
    expect(b.x + b.w).toBe(25);
    expect(b.vx).toBe(0);
  });

  it('is not blocked sideways by the solid it stands on', () => {
    const b = body(0, 60, 600, 0); // bottom at 100 = top of the solid
    const r = moveBody(b, 1 / 60, [solid(1, 0, 100, 300, 50)]);
    expect(r.hitWall).toBe(false);
    expect(b.x).toBeCloseTo(10);
  });

  it('hits its head on a solid ceiling', () => {
    const b = body(50, 105, 0, -600);
    const r = moveBody(b, 1 / 60, [solid(1, 0, 50, 200, 50)]);
    expect(r.hitCeiling).toBe(true);
    expect(b.y).toBe(100);
    expect(b.vy).toBe(0);
  });

  it('ignores colliders that do not overlap horizontally', () => {
    const b = body(500, 50, 0, 600);
    expect(moveBody(b, 1 / 60, [platform(1, 0, 95)]).ground).toBeNull();
  });
});
