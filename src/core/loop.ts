/**
 * Fixed-timestep game loop driven by requestAnimationFrame.
 *
 * Physics runs at a constant STEP (deterministic, no tunnelling from long
 * frames); rendering runs once per animation frame with an interpolation
 * factor `alpha` in [0, 1).
 */

export const STEP = 1 / 60;
/** Longest frame we accept (seconds). Longer gaps (tab switch, breakpoint) are clamped. */
export const MAX_FRAME = 0.25;
/** Hard cap of physics steps per frame, to avoid a "spiral of death". */
export const MAX_STEPS = 8;

export interface LoopCallbacks {
  update(dt: number): void;
  render(alpha: number): void;
}

export interface AdvanceResult {
  steps: number;
  accumulator: number;
}

/**
 * Pure accumulator logic, separated from rAF so it can be unit-tested.
 * Returns how many fixed steps to run and the leftover time.
 */
export function advance(
  accumulator: number,
  frameSeconds: number,
  step = STEP,
  maxSteps = MAX_STEPS,
): AdvanceResult {
  let acc = accumulator + Math.min(Math.max(frameSeconds, 0), MAX_FRAME);
  let steps = 0;
  while (acc >= step && steps < maxSteps) {
    acc -= step;
    steps++;
  }
  // If we hit the cap, drop the backlog instead of carrying it forever.
  if (steps === maxSteps && acc >= step) acc = 0;
  return { steps, accumulator: acc };
}

export class GameLoop {
  private rafId: number | null = null;
  private last = 0;
  private accumulator = 0;

  constructor(private readonly callbacks: LoopCallbacks) {}

  get running(): boolean {
    return this.rafId !== null;
  }

  start(): void {
    if (this.running) return;
    this.last = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  private readonly frame = (now: number): void => {
    const { steps, accumulator } = advance(this.accumulator, (now - this.last) / 1000);
    this.last = now;
    this.accumulator = accumulator;
    for (let i = 0; i < steps; i++) this.callbacks.update(STEP);
    this.callbacks.render(this.accumulator / STEP);
    this.rafId = requestAnimationFrame(this.frame);
  };
}
