import type { Action, Input } from './input';

/**
 * Touch controls, logic only (no DOM): a virtual stick and buttons that feed
 * the same `Input` as the keyboard, so the game reads one set of actions.
 * The DOM side is `src/ui/touchpad.ts`.
 */
export interface StickDirs {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

const DIRS = ['left', 'right', 'up', 'down'] as const;

/**
 * Directions for a stick pushed by (dx, dy) px from its centre (y grows
 * downward). Nothing under a quarter of the radius; left/right past 0.35 of
 * it; up/down only past 0.55, so walking never climbs or drops by accident.
 */
export function stickToActions(dx: number, dy: number, radius: number): StickDirs {
  const none = { left: false, right: false, up: false, down: false };
  if (Math.hypot(dx, dy) < radius * 0.25) return none;
  return {
    left: dx < -radius * 0.35,
    right: dx > radius * 0.35,
    up: dy < -radius * 0.55,
    down: dy > radius * 0.55,
  };
}

/** Which finger (pointerId) holds what, so fingers can be lifted in any order. */
export class PadPointers {
  private stickId: number | null = null;
  private stick: StickDirs = { left: false, right: false, up: false, down: false };
  private readonly buttons = new Map<number, Action>();

  constructor(
    private readonly input: Input,
    private readonly radius: number,
  ) {}

  get stickActive(): boolean {
    return this.stickId !== null;
  }

  /**
   * A finger lands on the stick. Returns false (and changes nothing) if it is
   * the finger already holding it: some browsers repeat the start event.
   */
  stickStart(id: number): boolean {
    if (id === this.stickId) return false;
    if (this.stickId !== null) this.end(this.stickId);
    this.stickId = id;
    return true;
  }

  /** (dx, dy): finger offset from the stick's centre, in px. */
  stickMove(id: number, dx: number, dy: number): void {
    if (id !== this.stickId) return;
    const next = stickToActions(dx, dy, this.radius);
    for (const d of DIRS) {
      if (next[d] && !this.stick[d]) this.input.press(d);
      else if (!next[d] && this.stick[d]) this.input.release(d);
    }
    this.stick = next;
  }

  button(id: number, action: Action): void {
    this.buttons.set(id, action);
    this.input.press(action);
  }

  /** A finger lifted or cancelled. */
  end(id: number): void {
    if (id === this.stickId) {
      for (const d of DIRS) if (this.stick[d]) this.input.release(d);
      this.stick = { left: false, right: false, up: false, down: false };
      this.stickId = null;
    }
    const action = this.buttons.get(id);
    if (action) {
      this.buttons.delete(id);
      // Another finger may still hold the same button.
      if (![...this.buttons.values()].includes(action)) this.input.release(action);
    }
  }

  endAll(): void {
    if (this.stickId !== null) this.end(this.stickId);
    for (const id of [...this.buttons.keys()]) this.end(id);
  }
}
