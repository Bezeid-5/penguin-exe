import { describe, expect, it } from 'vitest';
import { advance, MAX_FRAME, STEP } from '../src/core/loop';

describe('advance (fixed-timestep accumulator)', () => {
  it('runs one step per 1/60 s frame', () => {
    const r = advance(0, STEP);
    expect(r.steps).toBe(1);
    expect(r.accumulator).toBeCloseTo(0, 10);
  });

  it('keeps the remainder for the next frame', () => {
    const r = advance(0, STEP * 1.5);
    expect(r.steps).toBe(1);
    expect(r.accumulator).toBeCloseTo(STEP * 0.5, 10);
  });

  it('runs zero steps on a short frame', () => {
    expect(advance(0, STEP / 3).steps).toBe(0);
  });

  it('clamps very long frames (tab switch)', () => {
    const r = advance(0, 10, STEP, 1000);
    expect(r.steps).toBe(Math.floor(MAX_FRAME / STEP));
  });

  it('caps steps and drops the backlog', () => {
    const r = advance(0, MAX_FRAME, STEP, 4);
    expect(r.steps).toBe(4);
    expect(r.accumulator).toBe(0);
  });

  it('ignores negative frame times', () => {
    expect(advance(0, -1)).toEqual({ steps: 0, accumulator: 0 });
  });
});
