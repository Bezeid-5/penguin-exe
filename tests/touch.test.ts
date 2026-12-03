import { describe, expect, it } from 'vitest';
import { Input } from '../src/core/input';
import { PadPointers, stickToActions } from '../src/core/touch';

describe('stickToActions', () => {
  it('does nothing at rest or in the dead zone', () => {
    expect(stickToActions(0, 0, 60)).toEqual({ left: false, right: false, up: false, down: false });
    expect(stickToActions(10, 0, 60).right).toBe(false);
  });

  it('maps horizontal and vertical pushes', () => {
    expect(stickToActions(30, 0, 60)).toMatchObject({ right: true, left: false, down: false });
    expect(stickToActions(-30, 40, 60)).toMatchObject({ left: true, down: true });
    expect(stickToActions(0, -40, 60).up).toBe(true);
  });
});

describe('PadPointers (touch pad state, one entry per finger)', () => {
  it('stick and jump held together with two fingers', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, -40, 0);
    pad.button(2, 'jump');
    expect(input.isDown('left')).toBe(true);
    expect(input.isDown('jump')).toBe(true);
  });

  it('a cancelled stick finger releases its directions (Review Focus 1)', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, -40, 0);
    pad.end(1);
    expect(input.isDown('left')).toBe(false);
  });

  it('releasing one finger keeps the other one held', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, 40, 0);
    pad.button(2, 'jump');
    pad.end(2);
    expect(input.isDown('jump')).toBe(false);
    expect(input.isDown('right')).toBe(true);
  });

  it('a repeated start from the finger already on the stick keeps its direction', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, 40, 0);
    expect(pad.stickStart(1)).toBe(false);
    expect(input.isDown('right')).toBe(true);
  });

  it('endAll (blur, hide) releases everything', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, 40, 40);
    pad.button(2, 'act');
    pad.endAll();
    for (const a of ['left', 'right', 'up', 'down', 'jump', 'act'] as const) expect(input.isDown(a)).toBe(false);
  });

  it('moving the stick from left to right swaps the held direction', () => {
    const input = new Input();
    const pad = new PadPointers(input, 60);
    pad.stickStart(1);
    pad.stickMove(1, -40, 0);
    pad.stickMove(1, 40, 0);
    expect(input.isDown('left')).toBe(false);
    expect(input.isDown('right')).toBe(true);
  });
});
